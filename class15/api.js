const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = process.env.PORT ?? 3000;
const FILE = path.join(__dirname, "datas", "users.json");

// read the file → array
const readUsers = async () => JSON.parse(await fs.readFile(FILE, "utf8"));

// write the array → file; temp + rename means the file is never half-written
async function saveUsers(users) {
  await fs.writeFile(FILE + ".tmp", JSON.stringify(users, null, 2));
  await fs.rename(FILE + ".tmp", FILE);
}

// collect the request body, then turn it into an object
async function readBody(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  return JSON.parse(body);
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  try {
    const users = await readUsers();
    const url = new URL(req.url, "http://localhost");
    const id = Number(url.pathname.split("/").pop()); // "/api/users/3" → 3

    // GET /api/users → all users
    if (req.method === "GET" && url.pathname === "/api/users") {
      return res.end(JSON.stringify(users));
    }

    // GET /api/users/3 → one user
    if (req.method === "GET" && url.pathname.startsWith("/api/users/")) {
      const user = users.find((u) => u.id === id);
      if (!user) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      return res.end(JSON.stringify(user));
    }

    // POST /api/users → create; the server picks the id
    if (req.method === "POST" && url.pathname === "/api/users") {
      const body = await readBody(req);
      const nextId = Math.max(0, ...users.map((u) => u.id)) + 1;
      const user = { id: nextId, name: body.name, age: body.age };
      users.push(user);
      await saveUsers(users);
      res.statusCode = 201;
      return res.end(JSON.stringify(user));
    }

    // PUT /api/users/3 → replace the whole user
    if (req.method === "PUT" && url.pathname.startsWith("/api/users/")) {
      const body = await readBody(req);
      const index = users.findIndex((u) => u.id === id);
      if (index === -1) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      users[index] = { id: id, name: body.name, age: body.age };
      await saveUsers(users);
      return res.end(JSON.stringify(users[index]));
    }

    // PATCH /api/users/3 → change only the fields that were sent
    if (req.method === "PATCH" && url.pathname.startsWith("/api/users/")) {
      const body = await readBody(req);
      const user = users.find((u) => u.id === id);
      if (!user) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      if (body.name !== undefined) user.name = body.name;
      if (body.age !== undefined) user.age = body.age;
      await saveUsers(users);
      return res.end(JSON.stringify(user));
    }

    // DELETE /api/users/3 → remove the user
    if (req.method === "DELETE" && url.pathname.startsWith("/api/users/")) {
      const index = users.findIndex((u) => u.id === id);
      if (index === -1) { res.statusCode = 404; return res.end(JSON.stringify({ error: "User not found" })); }
      users.splice(index, 1);
      await saveUsers(users);
      res.statusCode = 204; // success, no body
      return res.end();
    }

    // the path exists, but not for this method
    if (url.pathname === "/api/users" || url.pathname.startsWith("/api/users/")) {
      res.statusCode = 405;
      return res.end(JSON.stringify({ error: "Method not allowed" }));
    }

    // no such route
    res.statusCode = 404;
    return res.end(JSON.stringify({ error: "Not found" }));
  } catch (err) {
    console.error("Request failed:", err.message);
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Something went wrong" }));
  }
});

server.listen(PORT, () => {
  console.log(`API → http://localhost:${PORT}/api/users`);
});
