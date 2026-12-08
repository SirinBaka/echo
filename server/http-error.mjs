export function problem(statusCode,message) {
  return Object.assign(new Error(message),{statusCode})
}
