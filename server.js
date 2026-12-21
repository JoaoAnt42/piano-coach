import http from 'node:http';

export const PAGE_FILES = [];

export function createServer() {
  return http.createServer((request, response) => {
    response.statusCode = 404;
    response.end();
  });
}
