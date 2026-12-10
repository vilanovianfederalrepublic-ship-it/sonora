
const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders
    }
  });

const fail = (message, status = 400) =>
  json({ error: message }, status);

const uid = () => crypto.randomUUID();
const encoder = new TextEncoder();
const SESSION_SECONDS = 60 * 60 * 24 * 30;

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(value) {
  return bytesToHex(
    await crypto.subtle.digest("SHA-256", encoder.encode(value))
  );
}

async function passwordHash(password, saltHex) {
  const salt = saltHex
    ? Uint8Array.from(
        saltHex.match(/.{2}/g) || [],
        pair => parseInt(pair, 16)
      )
    : crypto.getRandomValues(new Uint8Array(16));

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations: 100000
    },
    key,
    256
  );

  return `${bytesToHex(salt)}:${bytesToHex(bits)}`;
}

async function verifyPassword(password, stored) {
  if (
    typeof stored !== "string" ||
    !/^[a-f0-9]{32}:[a-f0-9]{64}$/i.test(stored)
  ) {
    return false;
  }

  const [salt, expected] = stored.split(":");
  const actual = await passwordHash(password, salt);

  return actual.split(":")[1] === expected;
}

function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";

  const part = cookie
    .split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(`${name}=`));

  if (!part) return null;

  try {
    return decodeURIComponent(part.slice(name.length + 1));
  } catch {
    return null;
  }
}

function sessionCookie(value, maxAge) {
  return `sonora_session=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function currentUser(request, env) {
  const token = cookieValue(request, "sonora_session");

  if (!token) return null;

  const tokenHash = await sha256(token);

  const row = await env.DB.prepare(
    `SELECT users.id, users.username
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`
  )
    .bind(tokenHash, Math.floor(Date.now() / 1000))
    .first();

  return row || null;
}

async function readBody(request) {
  try {
    const value = await request.json();
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

function validTrackId(value) {
  return (
    typeof value === "string" &&
    /^[a-z0-9-]{1,50}$/.test(value)
  );
}

export async function onRequest({ request, env }) {
  if (!env.DB) {
    return fail("Database is not configured.", 503);
  }

  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/?/, "");
  const method = request.method;

  try {
    // CURRENT USER
    if (method === "GET" && route === "me") {
      const user = await currentUser(request, env);

      return json({
        user: user
          ? { id: user.id, username: user.username }
          : null
      });
    }

    // REGISTER
    if (method === "POST" && route === "register") {
      const data = await readBody(request);

      const username = String(data?.username || "").trim();
      const password = String(data?.password || "");

      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        return fail(
          "Username must be 3–20 characters: letters, numbers, or underscores."
        );
      }

      if (password.length < 10 || password.length > 128) {
        return fail("Password must be 10–128 characters.");
      }

      const id = uid();
      const token = `${uid()}${uid()}`;
      const expires =
        Math.floor(Date.now() / 1000) + SESSION_SECONDS;

      const hash = await passwordHash(password);
      const tokenHash = await sha256(token);

      try {
        await env.DB.batch([
          env.DB.prepare(
            "INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)"
          ).bind(id, username, hash),

          env.DB.prepare(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"
          ).bind(tokenHash, id, expires)
        ]);
      } catch (error) {
        if (String(error).toUpperCase().includes("UNIQUE")) {
          return fail("That username is already taken.", 409);
        }

        console.error("SONORA REGISTRATION ERROR:", error);

        return fail(
          "Could not create account. Please try again.",
          500
        );
      }

      return json(
        { user: { id, username } },
        201,
        {
          "set-cookie": sessionCookie(token, SESSION_SECONDS)
        }
      );
    }

    // LOGIN
    if (method === "POST" && route === "login") {
      const data = await readBody(request);

      const username = String(data?.username || "").trim();
      const password = String(data?.password || "");

      if (!username || !password) {
        return fail("Enter your username and password.");
      }

      const user = await env.DB.prepare(
        "SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE"
      )
        .bind(username)
        .first();

      if (
        !user ||
        !(await verifyPassword(password, user.password_hash))
      ) {
        return fail("Incorrect username or password.", 401);
      }

      const token = `${uid()}${uid()}`;
      const expires =
        Math.floor(Date.now() / 1000) + SESSION_SECONDS;

      await env.DB.prepare(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"
      )
        .bind(await sha256(token), user.id, expires)
        .run();

      return json(
        {
          user: {
            id: user.id,
            username: user.username
          }
        },
        200,
        {
          "set-cookie": sessionCookie(token, SESSION_SECONDS)
        }
      );
    }

    // LOGOUT
    if (method === "POST" && route === "logout") {
      const token = cookieValue(request, "sonora_session");

      if (token) {
        await env.DB.prepare(
          "DELETE FROM sessions WHERE token_hash = ?"
        )
          .bind(await sha256(token))
          .run();
      }

      return json(
        { ok: true },
        200,
        {
          "set-cookie": sessionCookie("", 0)
        }
      );
    }

    // AUTHENTICATION REQUIRED
    const user = await currentUser(request, env);

    if (!user) {
      return fail("Sign in to use this feature.", 401);
    }

    // GET PLAYLIST
    if (method === "GET" && route === "playlist") {
      const { results } = await env.DB.prepare(
        "SELECT track_id FROM playlist_items WHERE user_id = ? ORDER BY added_at DESC"
      )
        .bind(user.id)
        .all();

      return json({
        tracks: results.map(row => row.track_id)
      });
    }

    // ADD TO PLAYLIST
    if (method === "POST" && route === "playlist") {
      const data = await readBody(request);
      const trackId = String(data?.trackId || "");

      if (!validTrackId(trackId)) {
        return fail("Invalid track.");
      }

      await env.DB.prepare(
        "INSERT OR IGNORE INTO playlist_items (id, user_id, track_id) VALUES (?, ?, ?)"
      )
        .bind(uid(), user.id, trackId)
        .run();

      return json({ ok: true }, 201);
    }

    // REMOVE FROM PLAYLIST
    if (
      method === "DELETE" &&
      route.startsWith("playlist/")
    ) {
      const trackId = route.slice("playlist/".length);

      if (!validTrackId(trackId)) {
        return fail("Invalid track.");
      }

      await env.DB.prepare(
        "DELETE FROM playlist_items WHERE user_id = ? AND track_id = ?"
      )
        .bind(user.id, trackId)
        .run();

      return json({ ok: true });
    }

    // GET COMMENTS
    if (
      method === "GET" &&
      route.startsWith("comments/")
    ) {
      const trackId = route.slice("comments/".length);

      if (!validTrackId(trackId)) {
        return fail("Invalid track.");
      }

      const { results } = await env.DB.prepare(
        `SELECT comments.id, comments.body, comments.created_at, users.username
         FROM comments
         JOIN users ON users.id = comments.user_id
         WHERE comments.track_id = ?
         ORDER BY comments.created_at DESC
         LIMIT 100`
      )
        .bind(trackId)
        .all();

      return json({ comments: results });
    }

    // POST COMMENT
    if (method === "POST" && route === "comments") {
      const data = await readBody(request);

      const trackId = String(data?.trackId || "");
      const message = String(data?.body || "").trim();

      if (!validTrackId(trackId)) {
        return fail("Invalid track.");
      }

      if (!message || message.length > 500) {
        return fail("Comment must be 1–500 characters.");
      }

      await env.DB.prepare(
        "INSERT INTO comments (id, user_id, track_id, body) VALUES (?, ?, ?, ?)"
      )
        .bind(uid(), user.id, trackId, message)
        .run();

      return json({ ok: true }, 201);
    }

    return fail("Not found.", 404);

  } catch (error) {
    console.error("SONORA API ERROR:", error);

    return fail(
      "A server error occurred. Please try again.",
      500
    );
  }
}
