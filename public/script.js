let data = [];

let authToken = sessionStorage.getItem("pkkmcasAdminToken") || "";

let selectedId = null;
let pendingAction = null;
let editingItemId = null;
let unlocked = false;

const $ = id => document.getElementById(id);

const groups = {
  "1": "1st Team (First Year)",
  "2": "2nd Team (Second Year)",
  "3": "3rd Team (Third Year)"
};

const defaults = {
  first: 5,
  second: 3,
  third: 1
};

/* WELCOME SCREEN */

window.addEventListener("load", () => {
  setTimeout(() => {
    const welcome = $("welcomeScreen");
    if (welcome) welcome.style.display = "none";
  }, 4500);
});

/* SAVE DATA */

async function persist() {
  if (!authToken) {
    alert("Please unlock admin access again.");
    return false;
  }

  try {
    const response = await fetch("/api/data", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + authToken
      },
      body: JSON.stringify({ items: data })
    });

    if (response.status === 401) {
      authToken = "";
      sessionStorage.removeItem("pkkmcasAdminToken");
      unlocked = false;

      alert("Admin session expired. Please unlock again.");
      return false;
    }

    if (!response.ok) {
      throw new Error("Save failed");
    }

    renderScoreboard();

    return true;

  } catch (error) {
    alert("Could not save to the shared database. Check your internet connection and try again.");
    return false;
  }
}

/* HTML SECURITY */

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

/* SCOREBOARD */

function renderScoreboard() {

  const totals = {
    "1": 0,
    "2": 0,
    "3": 0
  };

  data.forEach(item => {

    ["first", "second", "third"].forEach(place => {

      const group = item[place + "Group"];

      const points = Number(
        item[place + "Score"] ?? defaults[place]
      );

      if (
        group &&
        totals[group] !== undefined &&
        item[place]
      ) {
        totals[group] += Number.isFinite(points) ? points : 0;
      }

    });

  });

  $("teamScores").innerHTML = Object.entries(groups).map(
    ([id, title]) => `
      <div class="place">
        <div class="medal">🏆</div>
        <strong>${esc(title)}</strong>
        <div class="winner">${totals[id]} points</div>
      </div>
    `
  ).join("");

}

/* ADMIN PASSWORD */

function askPassword(action) {

  pendingAction = action;

  $("password").value = "";
  $("passwordError").textContent = "";

  $("passwordModal").style.display = "flex";

  $("password").focus();

}

function authorized(action) {

  if (unlocked) {
    action();
  } else {
    askPassword(action);
  }

}

/* DISPLAY ARTS ITEMS */

function renderItems() {

  const grid = $("itemsGrid");

  if (!data.length) {

    grid.innerHTML = `
      <div class="empty">
        <h3>No arts items added yet</h3>
        <p>Use "Edit / Manage" to add your first item.</p>
      </div>
    `;

    return;
  }

  grid.innerHTML = data.map((item, index) => `

    <div class="item-card"
      style="animation-delay:${index * 0.08}s">

      <button class="item-open"
        data-open-id="${esc(item.id)}">

        <span class="tag">✨ Arts Festival Item</span>

        <h3>${esc(item.name)}</h3>

      </button>

      <button class="delete-item"
        data-delete-id="${esc(item.id)}">
        🗑 Delete item
      </button>

    </div>

  `).join("");

  /* OPEN ITEM */

  grid.querySelectorAll("[data-open-id]").forEach(button => {

    button.addEventListener("click", () => {

      openItem(button.dataset.openId);

    });

  });

  /* DELETE ITEM - ADMIN PASSWORD REQUIRED */

  grid.querySelectorAll("[data-delete-id]").forEach(button => {

    button.addEventListener("click", () => {

      const id = button.dataset.deleteId;

      authorized(async () => {

        const item = data.find(x => x.id === id);

        if (!item) return;

        if (!confirm(
          `Delete "${item.name}" and its saved results?`
        )) return;

        const previousData = [...data];

        data = data.filter(x => x.id !== id);

        const saved = await persist();

        if (!saved) {
          data = previousData;
          renderItems();
          renderScoreboard();
          return;
        }

        if (selectedId === id) {
          showHome();
        } else {
          renderItems();
        }

      });

    });

  });

}

/* OPEN RESULTS */

function openItem(id) {

  const item = data.find(x => x.id === id);

  if (!item) return;

  selectedId = id;

  renderSelectedItem(item);

  /* SHOW CELEBRATION */

  showCelebration(item);

}

/* RENDER ALL THREE WINNERS */

function renderSelectedItem(item) {

  $("home").style.display = "none";

  $("results").style.display = "block";

  $("selectedTitle").textContent = item.name;

  $("resultForm").style.display = "none";

  const positions = [
    ["🥇", "FIRST PLACE", "first"],
    ["🥈", "SECOND PLACE", "second"],
    ["🥉", "THIRD PLACE", "third"]
  ];

  $("podiums").innerHTML = positions.map(
    ([medal, label, place], index) => {

      const name = item[place];

      const group = item[place + "Group"];

      const points = Number(
        item[place + "Score"] ?? defaults[place]
      );

      return `

        <div class="place"
          style="animation-delay:${index * 0.15}s">

          <div class="medal">${medal}</div>

          <strong>${label}</strong>

          <div class="winner">
            ${name ? esc(name) : "Not announced"}
          </div>

          <div class="winner-group">
            ${group ? esc(groups[group] || "") : ""}
          </div>

          <div class="winner-points">
            ${name ? points + " points" : ""}
          </div>

        </div>

      `;

    }
  ).join("");

}

/* CELEBRATION POPUP */

function showCelebration(item) {

  const winner = item.first || "";

  const group = item.firstGroup
    ? groups[item.firstGroup] || ""
    : "";

  const points = winner
    ? Number(item.firstScore ?? defaults.first)
    : "—";

  $("celebrationItem").textContent = item.name;

  $("celebrationName").textContent =
    winner || "Winner not announced yet";

  $("celebrationGroup").textContent =
    group || "Group not announced";

  $("celebrationPoints").textContent = points;

  $("celebrationPopup").style.display = "flex";

  createConfetti();

}

/* CONFETTI ANIMATION */

function createConfetti() {

  const container = $("confettiContainer");

  container.innerHTML = "";

  const colors = [
    "#f4c66a",
    "#ff5d73",
    "#42d9ff",
    "#8aff8a",
    "#c58aff",
    "#ffffff"
  ];

  for (let i = 0; i < 100; i++) {

    const piece = document.createElement("span");

    piece.className = "confetti";

    piece.style.left = Math.random() * 100 + "%";

    piece.style.background =
      colors[Math.floor(Math.random() * colors.length)];

    piece.style.animationDuration =
      (2 + Math.random() * 3) + "s";

    piece.style.animationDelay =
      Math.random() * 1.5 + "s";

    piece.style.borderRadius =
      Math.random() > 0.5 ? "50%" : "2px";

    container.appendChild(piece);

  }

}

/* CLOSE CELEBRATION */

function closeCelebration() {

  $("celebrationPopup").style.display = "none";

  $("confettiContainer").innerHTML = "";

}

$("closeCelebration").onclick = closeCelebration;

$("celebrationPopup").addEventListener("click", event => {

  if (event.target === $("celebrationPopup")) {
    closeCelebration();
  }

});

document.addEventListener("keydown", event => {

  if (event.key === "Escape") {
    closeCelebration();
  }

});

/* RETURN HOME */

function showHome() {

  $("results").style.display = "none";

  $("home").style.display = "block";

  selectedId = null;

  renderItems();

}

/* ADD ARTS ITEM */

$("topEdit").onclick = () => {

  authorized(() => {

    $("managePanel").style.display = "block";

    $("itemName").value = "";

    editingItemId = null;

    $("formTitle").textContent = "Add an Arts Item";

    $("saveItem").textContent = "Add item";

    $("managePanel").scrollIntoView({
      behavior: "smooth"
    });

  });

};

/* SAVE NEW ITEM */

$("saveItem").onclick = async () => {

  const name = $("itemName").value.trim();

  if (!name) {
    alert("Please enter an arts item name.");
    return;
  }

  if (editingItemId) {

    const item = data.find(x => x.id === editingItemId);

    if (item) item.name = name;

  } else {

    data.push({

      id: crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now()),

      name,

      first: "",
      firstGroup: "",
      firstScore: 5,

      second: "",
      secondGroup: "",
      secondScore: 3,

      third: "",
      thirdGroup: "",
      thirdScore: 1

    });

  }

  const saved = await persist();

  if (!saved) return;

  $("managePanel").style.display = "none";

  renderItems();

};

$("cancelManage").onclick = () => {

  $("managePanel").style.display = "none";

};

$("backHome").onclick = showHome;

/* EDIT WINNERS */

$("editResults").onclick = () => {

  authorized(() => {

    const item = data.find(x => x.id === selectedId);

    if (!item) return;

    ["first", "second", "third"].forEach(place => {

      $(place).value = item[place] || "";

      $(place + "Group").value =
        item[place + "Group"] || "";

      $(place + "Score").value =
        item[place + "Score"] ?? defaults[place];

    });

    $("resultForm").style.display = "block";

    $("resultForm").scrollIntoView({
      behavior: "smooth"
    });

  });

};

/* SAVE WINNERS */

$("saveResults").onclick = async () => {

  const item = data.find(x => x.id === selectedId);

  if (!item) return;

  const previousItem = { ...item };

  ["first", "second", "third"].forEach(place => {

    item[place] = $(place).value.trim();

    item[place + "Group"] =
      $(place + "Group").value;

    item[place + "Score"] = Math.max(
      0,
      Number($(place + "Score").value) || 0
    );

    if (!item[place]) {
      item[place + "Group"] = "";
    }

  });

  const saved = await persist();

  if (!saved) {

    Object.assign(item, previousItem);

    renderSelectedItem(item);

    return;
  }

  renderScoreboard();

  renderSelectedItem(item);

};

/* CANCEL RESULT EDITING */

$("cancelResults").onclick = () => {

  $("resultForm").style.display = "none";

};

/* ADMIN LOGIN */

$("unlock").onclick = async () => {

  $("unlock").disabled = true;

  try {

    const response = await fetch("/api/login", {

      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        password: $("password").value
      })

    });

    const result = await response.json();

    if (response.ok && result.token) {

      authToken = result.token;

      sessionStorage.setItem(
        "pkkmcasAdminToken",
        authToken
      );

      unlocked = true;

      $("passwordModal").style.display = "none";

      const action = pendingAction;

      pendingAction = null;

      if (action) action();

    } else {

      $("passwordError").textContent =
        "Incorrect password. Please try again.";

    }

  } catch (error) {

    $("passwordError").textContent =
      "Could not connect. Please try again.";

  } finally {

    $("unlock").disabled = false;

  }

};

$("password").addEventListener("keydown", event => {

  if (event.key === "Enter") {
    $("unlock").click();
  }

});

$("closeModal").onclick = () => {

  $("passwordModal").style.display = "none";

  pendingAction = null;

};

/* LOAD SHARED DATABASE */

async function refreshSharedData() {

  try {

    const response = await fetch("/api/data", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Could not load shared data");
    }

    const result = await response.json();

    data = Array.isArray(result.items)
      ? result.items
      : [];

    renderItems();

    renderScoreboard();

    /*
      Update an already-open results page without
      repeatedly showing the celebration popup.
    */

    if (
      selectedId &&
      $("results").style.display === "block" &&
      $("resultForm").style.display !== "block"
    ) {

      const item = data.find(x => x.id === selectedId);

      if (item) {
        renderSelectedItem(item);
      } else {
        showHome();
      }

    }

  } catch (error) {

    $("itemsGrid").innerHTML = `
      <div class="empty">
        <h3>Unable to load results</h3>
        <p>Please check your internet connection and refresh.</p>
      </div>
    `;

  }

}

/* START WEBSITE */

refreshSharedData();

/* AUTO REFRESH EVERY FIVE SECONDS */

setInterval(refreshSharedData, 5000);
