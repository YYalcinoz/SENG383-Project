import { ROLE_HOME } from './roles.js'

// Only in-app paths made of safe characters are accepted: the path starts with a single "/"
// ("//" points to another site) and contains no backslash, space, tab or line break.
// Browsers read "\" as "/" and remove tabs and line breaks from URLs, so
// "/\evil.example.com" and "/<tab>/evil.example.com" really mean "//evil.example.com".
// The safe characters are the path characters of RFC 3986 (letters, digits, - . _ ~ ! $ &
// ' ( ) * + , ; = : @, %-encodings and /); everything else is rejected.
const SAFE_PATH = /^\/(?!\/)[\w\-.~!$&'()*+,;=:@%/]*$/

// Where to go after login: the protected page the user was sent to the login page from, otherwise
// the role's home page. The target is read only from React Router's location.state, never from the
// URL (a URL parameter is an open-redirect risk), and only a safe in-app path is accepted. search
// and hash are added after a safe path, so they cannot change the target site.
export function afterLoginPath(user, location) {
  const from = location?.state?.from
  const path = from?.pathname
  if (typeof path === 'string' && SAFE_PATH.test(path) && path !== '/login') {
    return path + (from.search ?? '') + (from.hash ?? '')
  }
  return ROLE_HOME[user.role] ?? '/'
}
