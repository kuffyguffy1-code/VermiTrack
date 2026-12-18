(function (global) {
  "use strict";

  const USERS_KEY = "vermitrack_users_v1";
  const SESSION_KEY = "vermitrack_session_v1";

  // Pure-JS SHA-256 so password hashing works reliably on both file:// and http(s)://
  function sha256Hex(str) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];

    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) {
        bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }

    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) {
      bytes.push((i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff));
    }

    const H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const W = new Array(64);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let i = 0; i < 16; i++) {
        W[i] =
          (bytes[offset + i * 4] << 24) |
          (bytes[offset + i * 4 + 1] << 16) |
          (bytes[offset + i * 4 + 2] << 8) |
          bytes[offset + i * 4 + 3];
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
        const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }

      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + W[i]) | 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;

        h = g; g = f; f = e;
        e = (d + temp1) | 0;
        d = c; c = b; b = a;
        a = (temp1 + temp2) | 0;
      }

      H[0] = (H[0] + a) | 0;
      H[1] = (H[1] + b) | 0;
      H[2] = (H[2] + c) | 0;
      H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0;
      H[5] = (H[5] + f) | 0;
      H[6] = (H[6] + g) | 0;
      H[7] = (H[7] + h) | 0;
    }

    return H.map((v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
  }

  function hashPassword(password, salt) {
    return sha256Hex(`${salt}:${password}:vermitrack`);
  }

  function loadUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function ensureDemoAccount() {
    const users = loadUsers();
    if (!users.some((u) => u.username === "demo")) {
      const salt = "demo-salt-v1";
      const demoUser = {
        id: "user-demo",
        name: "Dr. Lab Demo",
        username: "demo",
        role: "Researcher",
        salt,
        passwordHash: hashPassword("demo123", salt),
        createdAt: new Date().toISOString()
      };
      users.push(demoUser);
      saveUsers(users);
      if (global.VermiData && !global.VermiData.hasUserData(demoUser.id)) {
        global.VermiData.resetToSampleData(demoUser.id);
      }
    }
  }

  function sanitizeUser(user) {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      createdAt: user.createdAt
    };
  }

  function getCurrentUser() {
    ensureDemoAccount();
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw);
      if (!session || !session.userId) return null;
      const users = loadUsers();
      const found = users.find((u) => u.id === session.userId);
      return found ? sanitizeUser(found) : null;
    } catch {
      return null;
    }
  }

  function setSession(user) {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ userId: user.id, loggedInAt: new Date().toISOString() })
    );
  }

  function registerUser({ name, username, role, password, seedSample }) {
    ensureDemoAccount();
    const cleanName = String(name || "").trim();
    const cleanUsername = String(username || "").trim().toLowerCase();
    const cleanRole = role === "Researcher" ? "Researcher" : "Student";
    const rawPass = String(password || "");

    if (cleanName.length < 2) {
      return { ok: false, error: "Please enter your full name (at least 2 characters)." };
    }
    if (!/^[a-z0-9._-]{2,32}$/.test(cleanUsername)) {
      return { ok: false, error: "Username must be 2–32 characters (letters, numbers, ., _, -)." };
    }
    if (rawPass.length < 4) {
      return { ok: false, error: "Password must be at least 4 characters." };
    }

    const users = loadUsers();
    if (users.some((u) => u.username === cleanUsername)) {
      return { ok: false, error: "That username is already registered. Try logging in instead." };
    }

    const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const salt = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const user = {
      id,
      name: cleanName,
      username: cleanUsername,
      role: cleanRole,
      salt,
      passwordHash: hashPassword(rawPass, salt),
      createdAt: new Date().toISOString()
    };

    users.push(user);
    saveUsers(users);

    // Initialize isolated storage bucket for this user
    if (global.VermiData) {
      if (seedSample) {
        global.VermiData.resetToSampleData(id);
      } else {
        global.VermiData.saveBatches([], id);
      }
    }

    setSession(user);
    return { ok: true, user: sanitizeUser(user) };
  }

  function loginUser({ username, password }) {
    ensureDemoAccount();
    const cleanUsername = String(username || "").trim().toLowerCase();
    const rawPass = String(password || "");
    const users = loadUsers();
    const user = users.find((u) => u.username === cleanUsername);
    if (!user) {
      return { ok: false, error: "Invalid username or password." };
    }
    const expected = hashPassword(rawPass, user.salt);
    if (expected !== user.passwordHash) {
      return { ok: false, error: "Invalid username or password." };
    }
    setSession(user);
    return { ok: true, user: sanitizeUser(user) };
  }

  function loginDemo() {
    ensureDemoAccount();
    return loginUser({ username: "demo", password: "demo123" });
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function listRegisteredProfiles() {
    ensureDemoAccount();
    return loadUsers().map(sanitizeUser);
  }

  global.VermiAuth = {
    getCurrentUser,
    registerUser,
    loginUser,
    loginDemo,
    logout,
    listRegisteredProfiles,
    hashPassword
  };
})(window);
