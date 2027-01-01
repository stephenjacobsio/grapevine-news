"""Inspect Docker Hub's public registry without mutating it; fail closed."""
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

# Docker tag grammar cannot encode SemVer build metadata (+); we use release
# versions and optional prereleases only, as documented in RELEASING.md.
VERSION = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?")
IMAGE = re.compile(r"[a-z0-9]+(?:[._-][a-z0-9]+)*/[a-z0-9]+(?:[._-][a-z0-9]+)*")
ACCEPT = ", ".join(["application/vnd.oci.image.index.v1+json", "application/vnd.oci.image.manifest.v1+json",
                    "application/vnd.docker.distribution.manifest.list.v2+json", "application/vnd.docker.distribution.manifest.v2+json"])


def parse_version(value):
    match = VERSION.fullmatch(value)
    if not match or len(value) > 128:
        raise ValueError("Expected strict MAJOR.MINOR.PATCH with an optional SemVer prerelease.")
    major, minor, patch, prerelease = match.groups()
    if prerelease and any(part.isdigit() and len(part) > 1 and part[0] == "0" for part in prerelease.split(".")):
        raise ValueError("Numeric prerelease identifiers must not have leading zeroes.")
    return (int(major), int(minor), int(patch)), prerelease


def stable_aliases(version):
    numbers, prerelease = parse_version(version)
    return [] if prerelease else [f"{numbers[0]}.{numbers[1]}", str(numbers[0]), "latest"]


def may_advance(current, candidate):
    if current is None:
        return True
    old, pre = parse_version(current.removeprefix("v"))
    new, _ = parse_version(candidate)
    if pre:
        raise ValueError("Stable floating tag unexpectedly points to a prerelease.")
    return old < new


class Registry:
    def __init__(self, image):
        if not IMAGE.fullmatch(image):
            raise ValueError("Set DOCKERHUB_IMAGE to a public namespace/repository.")
        query = urllib.parse.urlencode({"service": "registry.docker.io", "scope": f"repository:{image}:pull"})
        with urllib.request.urlopen(f"https://auth.docker.io/token?{query}", timeout=20) as res:
            token = json.load(res)["token"]
        self.base = "https://registry-1.docker.io/v2/" + image
        self.headers = {"Authorization": "Bearer " + token, "Accept": ACCEPT}

    def request(self, path, allow_missing=False):
        try:
            with urllib.request.urlopen(urllib.request.Request(self.base + path, headers=self.headers), timeout=20) as res:
                return json.load(res), res.headers.get("Docker-Content-Digest")
        except urllib.error.HTTPError as ex:
            if ex.code == 404 and allow_missing:
                return None, None
            raise RuntimeError(f"Docker registry check failed (HTTP {ex.code}).") from None

    def inspect(self, tag):
        manifest, digest = self.request("/manifests/" + tag, allow_missing=True)
        if manifest is None:
            return None
        labels = {}
        for descriptor in manifest.get("manifests", []):
            platform = descriptor.get("platform", {})
            architecture = platform.get("architecture")
            if platform.get("os") != "linux" or architecture not in ("amd64", "arm64"):
                continue  # BuildKit attestations are not runnable images.
            if architecture in labels:
                raise ValueError("Unexpected duplicate platform in release manifest.")
            image, _ = self.request("/manifests/" + descriptor["digest"])
            config, _ = self.request("/blobs/" + image["config"]["digest"])
            labels[architecture] = config["config"].get("Labels", {})
        if set(labels) != {"amd64", "arm64"} or not digest or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
            raise ValueError("Expected verified Linux amd64 and arm64 manifest.")
        pairs = {(data.get("org.opencontainers.image.version"), data.get("org.opencontainers.image.revision")) for data in labels.values()}
        if len(pairs) != 1:
            raise ValueError("Release metadata is inconsistent across platforms.")
        version, revision = pairs.pop()
        if not version or not revision:
            raise ValueError("Release image is missing OCI version/revision metadata.")
        return {"digest": digest, "version": version, "revision": revision}


def inspect_exact(registry, version, revision):
    exact = registry.inspect(version)
    if exact and (exact["version"] != version or exact["revision"] != revision):
        raise ValueError("The exact version already exists with different source metadata. Never overwrite it.")
    return exact


def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["validate", "existing", "verify", "aliases"])
    args = parser.parse_args()
    tag = os.environ["RELEASE_TAG"]
    if not tag.startswith("v"):
        raise ValueError("Expected a Git tag beginning with v.")
    version = tag[1:]
    parse_version(version)
    if args.command == "validate":
        print(version)
        return
    registry = Registry(os.environ["DOCKERHUB_IMAGE"])
    exact = inspect_exact(registry, version, os.environ["RELEASE_SHA"])
    if args.command == "existing":
        print(exact["digest"] if exact else "")
    elif args.command == "verify":
        if not exact:
            raise ValueError("Published version is missing.")
        print(exact["digest"])
    else:
        if not exact:
            raise ValueError("Exact version must exist before promotion.")
        for alias in stable_aliases(version):
            current = registry.inspect(alias)
            if current and current["digest"] == exact["digest"]:
                continue
            if current and current["version"].removeprefix("v") == version:
                raise ValueError("Alias points at a different digest for this version.")
            if may_advance(current["version"] if current else None, version):
                print(alias)


if __name__ == "__main__":
    main()
