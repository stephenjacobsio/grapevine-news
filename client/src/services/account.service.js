async function request(path='', method='GET', data) {
  const response = await fetch('/api/account'+path, {
    method, credentials:'same-origin',
    ...(data !== undefined ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {}),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Account request failed.');
  return body;
}
export const accountStatus = () => request();
export const authenticate = (mode, credentials) => request('/'+mode,'POST',credentials);
export const logoutAccount = () => request('/logout','POST');
export const getBookmarks = () => request('/bookmarks');
export const saveBookmark = article => request('/bookmarks','PUT',article);
export const removeBookmark = url => request('/bookmarks','DELETE',{url});
