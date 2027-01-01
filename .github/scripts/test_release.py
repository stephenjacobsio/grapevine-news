import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from release import parse_version, stable_aliases, may_advance, inspect_exact


class VersionTests(unittest.TestCase):
    def test_strict_versions(self):
        for version in ("0.6.0", "1.2.3-rc.1", "1.0.0-alpha.beta", "1.0.0-01a"):
            parse_version(version)
        for version in ("01.2.3", "1.02.3", "1.2.03", "1.2", "1.2.3-rc.01", "1.2.3-", "1.2.3+build", "v1.2.3"):
            with self.assertRaises(ValueError, msg=version):
                parse_version(version)

    def test_aliases_only_for_stable(self):
        self.assertEqual(stable_aliases("1.2.3"), ["1.2", "1", "latest"])
        self.assertEqual(stable_aliases("1.3.0-rc.1"), [])

    def test_monotonic_aliases(self):
        self.assertTrue(may_advance(None, "1.2.3"))
        self.assertTrue(may_advance("v1.2.9", "1.10.0"))
        self.assertFalse(may_advance("2.0.0", "1.9.0"))
        self.assertFalse(may_advance("1.2.3", "1.2.3"))

    def test_exact_retry_identity(self):
        class Registry:
            @staticmethod
            def inspect(_):
                return {"version": "1.2.3", "revision": "same", "digest": "digest"}
        self.assertEqual(inspect_exact(Registry(), "1.2.3", "same")["digest"], "digest")
        with self.assertRaises(ValueError):
            inspect_exact(Registry(), "1.2.3", "different")


class TagTests(unittest.TestCase):
    def test_dispatch_creates_once_and_rejects_moving_or_stale_tags(self):
        script = Path(__file__).with_name("ensure-release-tag.sh").resolve()
        with tempfile.TemporaryDirectory() as root:
            origin = Path(root) / "origin.git"
            work = Path(root) / "work"
            subprocess.run(["git", "init", "--bare", str(origin)], check=True, capture_output=True)
            subprocess.run(["git", "init", "-b", "master", str(work)], check=True, capture_output=True)

            def git(*args):
                return subprocess.check_output(["git", *args], cwd=work, text=True,
                                               stderr=subprocess.STDOUT).strip()

            git("config", "user.name", "Test")
            git("config", "user.email", "test@example.invalid")
            git("remote", "add", "origin", str(origin))
            git("commit", "--allow-empty", "-m", "first")
            git("push", "origin", "master")
            first = git("rev-parse", "HEAD")

            def ensure(tag, sha, event):
                env = dict(os.environ, RELEASE_TAG=tag, RELEASE_SHA=sha, RELEASE_EVENT=event)
                return subprocess.run(["bash", str(script)], cwd=work, env=env, capture_output=True, text=True)

            self.assertNotEqual(ensure("v1.0.0", first, "push").returncode, 0)
            self.assertEqual(ensure("v1.0.0", first, "workflow_dispatch").returncode, 0)
            self.assertEqual(git("rev-parse", "v1.0.0^{commit}"), first)
            self.assertEqual(ensure("v1.0.0", first, "workflow_dispatch").returncode, 0)
            self.assertEqual(ensure("v1.0.0", first, "push").returncode, 0)
            git("commit", "--allow-empty", "-m", "second")
            git("push", "origin", "master")
            second = git("rev-parse", "HEAD")
            self.assertNotEqual(ensure("v1.0.0", second, "workflow_dispatch").returncode, 0)
            git("checkout", "--detach", first)
            self.assertNotEqual(ensure("v1.0.1", first, "workflow_dispatch").returncode, 0)
            self.assertEqual(git("rev-parse", "v1.0.0^{commit}"), first)


if __name__ == "__main__":
    unittest.main()
