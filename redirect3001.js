const http = require("http");

const server = http.createServer((req, res) => {
  const target = `http://localhost:3000${req.url || ""}`;
  res.writeHead(302, {
    Location: target,
    "Access-Control-Allow-Origin": "*",
  });
  res.end(`Redirecting to ${target}`);
});

server.listen(3001, () => {
  console.log("Port 3001 redirect service active -> forwarding to http://localhost:3000");
});
