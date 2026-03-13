import express, { Request, Response } from "express";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import livereload from "livereload";
import connectLivereload from "connect-livereload";
import cookieParser from "cookie-parser";
import db from "./utils/db.js";
import { TSHIRT_COLLECTION } from "./utils/tshirt.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = 3000;

const liveReloadServer = livereload.createServer({
  exts: ["html", "js", "css", "tsx", "ts"],
  debug: false,
});

liveReloadServer.watch([
  join(__dirname, "../public"),
  join(__dirname, "../dist"),
  join(__dirname, "../src"),
]);

app.use(connectLivereload());
app.use(cookieParser());
app.use(express.json());
app.use(express.static(join(__dirname, "../public")));
app.use("/dist", express.static(join(__dirname, "../dist")));

// Cart endpoints ---

app.get("/api/cart", async (req: Request, res: Response) => {
  const userName = req.cookies?.user;
  if (!userName) {
    return res.status(401).json({ error: "Not logged in" });
  }
  try {
    const cartItems = await db`
      SELECT p.id
      FROM carts c
      JOIN users u ON c.user_id = u.id
      JOIN products p ON c.product_id = p.id
      WHERE u.name = ${userName}
    `;
    res.json(cartItems.map((item) => item.id));
  } catch (error) {
    console.error("Error fetching cart:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post("/api/cart", async (req: Request, res: Response) => {
  const userName = req.cookies?.user;
  if (!userName) {
    return res.status(401).json({ error: "Not logged in" });
  }
  const { productId } = req.body;
  if (!productId) {
    return res.status(400).json({ error: "productId is required" });
  }
  try {
    const [user] = await db`SELECT id FROM users WHERE name = ${userName}`;
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    await db`
      INSERT INTO carts (user_id, product_id)
      VALUES (${user.id}, ${productId})
      ON CONFLICT DO NOTHING
    `;
    res.json({ success: true });
  } catch (error) {
    console.error("Error adding to cart:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.delete("/api/cart", async (req: Request, res: Response) => {
  const userName = req.cookies?.user;
  if (!userName) {
    return res.status(401).json({ error: "Not logged in" });
  }
  const { productId } = req.body;
  if (!productId) {
    return res.status(400).json({ error: "productId is required" });
  }
  try {
    const [user] = await db`SELECT id FROM users WHERE name = ${userName}`;
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    await db`
      DELETE FROM carts
      WHERE user_id = ${user.id} AND product_id = ${productId}
    `;
    res.json({ success: true });
  } catch (error) {
    console.error("Error removing from cart:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Auth endpoints ---

app.get("/api/auth/user", async (req: Request, res: Response<{user: string | null}>) => {
  const userName = req.cookies?.user;
  res.json({ user: userName || null });
});

app.post("/api/auth/login", async (req: Request, res: Response) => {
  const { name } = req.body;
  if (!name) {
    return res.status(400).json({ error: "name is required" });
  }
  try {
    await db`
      INSERT INTO users (name)
      VALUES (${name})
      ON CONFLICT (name) DO NOTHING
    `;
    res.cookie("user", name, { httpOnly: true });
    res.json({ success: true });
  } catch (error) {
    console.error("Error logging in:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post("/api/auth/logout", (req: Request, res: Response) => {
  res.clearCookie("user");
  res.json({ success: true });
});

// Product endpoints ---

app.get("/api/products", async (req: Request, res: Response) => {
  res.json(TSHIRT_COLLECTION);
});

// ---

app.get("/", (req: Request, res: Response) => {
  res.sendFile(join(__dirname, "../public/index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

process.on("SIGINT", () => {
  liveReloadServer.close();
  process.exit(0);
});
