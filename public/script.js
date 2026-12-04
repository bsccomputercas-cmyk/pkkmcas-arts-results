
let data = [];
let authToken = sessionStorage.getItem("pkkmcasAdminToken") || "";
let selectedId = null;
let pendingAction = null;
let editingItemId = null;
let imageUploadTargetId = null;
let unlocked = false;

const $ = id => document.getElementById(id);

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
      return;
    }

    if (!response.ok) throw new Error("Save failed");

    renderScoreboard();
    return true;

  } catch (error) {
    alert("Could not save to the shared database. Check your internet connection and try again.");
    return false;
  }
}

/* Team scoreboard */
function renderScoreboard() {
  const groups = [
    ["1", "Group1-Jwala"],
    ["2", "Group 2-Dhwani"],
    ["3", "Group3- vajra"]
  ];

  const totals = {
    "1": 0,
    "2": 0,
    "3": 0
  };

  data.forEach(item => {
    ["first", "second", "third"].forEach(place => {
      const group = item[place + "Group"];
      const points = Number(
        item[place + "Score"] ??
        ({ first: 5, second: 3, third: 1 }[place])
      );

      if (group && totals[group] !== undefined && item[place]) {
        totals[group] += Number.isFinite(points) ? points : 0;
      }
    });
  });

  $("teamScores").innerHTML = groups.map(([id, title]) => `
    <div class="place">
      <div class="medal">🏆</div>
      <strong>${title}</strong>
      <div class="winner">${totals[id]} points</div>
    </div>
  `).join("");
}

/* HTML safety */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

/* Admin password */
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
    return;
  }

  askPassword(action);
}

/* Arts items and search */
function renderItems() {
  const grid = $("itemsGrid");
  const searchText = $("itemSearch").value.trim().toLowerCase();

  if (!data.length) {
    grid.innerHTML = `
      <div class="empty">
        <h3>No arts items added yet</h3>
        <p>Use “Edit / Manage” to add your first item.</p>
      </div>
    `;
    return;
  }

  const filteredItems = data.filter(item =>
    String(item.name || "").toLowerCase().includes(searchText)
  );

  if (!filteredItems.length) {
    grid.innerHTML = `
      <div class="empty">
        <h3>No matching arts items found</h3>
        <p>Try searching with another item name.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filteredItems.map(item => `
    <div class="item-card">
      ${item.imageUrl ? `<img class="item-thumbnail" src="${esc(item.imageUrl)}" alt="${esc(item.name)}">` : ""}
      <button class="item-open" data-open-id="${esc(item.id)}">
        <span class="tag">Arts item</span>
        <h3>${esc(item.name)}</h3>
      </button>

      <button class="upload-item-image" data-image-id="${esc(item.id)}">
        🖼 Upload / change image
      </button>
      <button class="delete-item" data-delete-id="${esc(item.id)}">
        🗑 Delete item
      </button>
    </div>
  `).join("");

  grid.querySelectorAll("[data-open-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      openItem(btn.dataset.openId, true);
    });
  });

  grid.querySelectorAll("[data-delete-id]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.deleteId;

      authorized(async () => {
        const item = data.find(x => x.id === id);
        if (!item) return;

        if (!confirm(`Delete "${item.name}" and its saved results? This cannot be undone.`)) {
          return;
        }

        data = data.filter(x => x.id !== id);

        const saved = await persist();
        if (saved && item.imageKey) {
          deleteStoredImage(id, item.imageKey);
        }

        if (selectedId === id) {
          selectedId = null;
          showHome();
        } else {
          renderItems();
        }
      });
    });
  });

  grid.querySelectorAll("[data-image-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.imageId;
      authorized(() => {
        const item = data.find(x => x.id === id);
        if (!item) return;
        imageUploadTargetId = id;
        $("itemImage").value = "";
        $("imageUploadHelp").textContent = "Choose an image for “" + item.name + "”. It will be compressed to 2 MB or less and shared with all visitors.";
        $("managePanel").style.display = "block";
        $("formTitle").textContent = "Upload image for " + item.name;
        $("itemName").parentElement.style.display = "none";
        $("saveItem").style.display = "none";
        $("cancelManage").textContent = "Close";
        $("managePanel").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  });
}

/* Open arts item and show congratulations popup */
function openItem(id, showPopup = true) {
  selectedId = id;

  const item = data.find(x => x.id === id);
  if (!item) return;

  $("home").style.display = "none";
  $("results").style.display = "block";
  $("selectedTitle").textContent = item.name;
  $("resultForm").style.display = "none";

  const artImage = item.imageUrl || "";
  const selectedArtImage = $("selectedArtImage");
  const popupArtImage = $("congratsArtImage");
  [selectedArtImage, popupArtImage].forEach(image => {
    if (artImage) {
      image.src = artImage;
      image.style.display = "block";
    } else {
      image.removeAttribute("src");
      image.style.display = "none";
    }
  });

  const teamNames = {
    "1": "Group1-Jwala",
    "2": "Group 2-Dhwani",
    "3": "Group3- vajra"
  };

  const firstTeam = item.firstGroup
    ? teamNames[item.firstGroup]
    : "";

  $("congratsWinner").textContent =
    item.first || "Not announced";

  $("congratsTeam").textContent = firstTeam;

  $("congratsPoints").textContent = item.first
    ? Number(item.firstScore ?? 5) + " points"
    : "";

  /* Display all three positions */
  $("podiums").innerHTML = [
    ["🥇", "FIRST PLACE", item.first, "first"],
    ["🥈", "SECOND PLACE", item.second, "second"],
    ["🥉", "THIRD PLACE", item.third, "third"]
  ].map(([medal, label, name, place]) => {
    const group = item[place + "Group"];
    const team = group ? teamNames[group] : "";

    return `
      <div class="place">
        <div class="medal">${medal}</div>
        <strong>${label}</strong>
        <div class="winner">
          ${name ? esc(name) : "Not announced"}
        </div>
        <div>${team ? esc(team) : ""}</div>
        <div>
          ${name
            ? Number(item[place + "Score"] ??
              ({ first: 5, second: 3, third: 1 }[place])) + " points"
            : ""}
        </div>
      </div>
    `;
  }).join("");

  /* Only open popup on an actual item click */
  if (showPopup) {
    $("congratsOverlay").style.display = "flex";
  }
}

/* Congratulations popup buttons */
function closeCongrats() {
  $("congratsOverlay").style.display = "none";
}

$("congratsContinue").onclick = closeCongrats;
$("congratsClose").onclick = closeCongrats;

/* Image compression and shared Cloudflare R2 upload */
async function compressArtsImage(file) {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Please choose a JPG, PNG or WebP image.");
  }

  let source, width, height, cleanup = () => {};
  if ("createImageBitmap" in window) {
    const bitmap = await createImageBitmap(file);
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
    cleanup = () => bitmap.close();
  } else {
    const objectUrl = URL.createObjectURL(file);
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("The selected image could not be opened."));
      img.src = objectUrl;
    });
    source = image;
    width = image.naturalWidth;
    height = image.naturalHeight;
    cleanup = () => URL.revokeObjectURL(objectUrl);
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is not supported in this browser.");

    let maxSide = 1800;
    const qualities = [0.84, 0.76, 0.68, 0.60, 0.52, 0.44];

    for (let sizeStep = 0; sizeStep < 9; sizeStep++) {
      const scale = Math.min(1, maxSide / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);

      for (const quality of qualities) {
        const blob = await new Promise(resolve =>
          canvas.toBlob(resolve, "image/webp", quality)
        );
        if (blob && blob.size <= 2 * 1024 * 1024) {
          return blob;
        }
      }

      maxSide = Math.floor(maxSide * 0.82);
    }

    throw new Error("This image could not be compressed below 2 MB. Please choose another image.");
  } finally {
    cleanup();
  }
}

async function deleteStoredImage(itemId, key) {
  if (!authToken || !key) return;
  try {
    await fetch("/api/images/" + encodeURIComponent(itemId), {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + authToken
      },
      body: JSON.stringify({ key })
    });
  } catch (error) {
    console.warn("Could not remove the previous arts image:", error);
  }
}

async function saveItemImage(item, file) {
  try {
    const compressed = await compressArtsImage(file);
    if (compressed.size > 2 * 1024 * 1024) {
      throw new Error("The compressed image is larger than 2 MB.");
    }

    const response = await fetch("/api/images/" + encodeURIComponent(item.id), {
      method: "POST",
      headers: {
        "Content-Type": compressed.type || "image/webp",
        "Authorization": "Bearer " + authToken
      },
      body: compressed
    });

    const result = await response.json();
    if (!response.ok || !result.key || !result.url) {
      throw new Error(result.error || "Image upload failed.");
    }

    const oldKey = item.imageKey;
    item.imageKey = result.key;
    item.imageUrl = result.url;

    const saved = await persist();
    if (!saved) {
      item.imageKey = oldKey || "";
      if (!oldKey) delete item.imageKey;
      deleteStoredImage(item.id, result.key);
      return false;
    }

    if (oldKey && oldKey !== result.key) {
      deleteStoredImage(item.id, oldKey);
    }

    renderItems();
    if (selectedId === item.id) openItem(item.id, false);
    return true;
  } catch (error) {
    alert(error.message || "Could not upload the image. Please try again.");
    return false;
  }
}

$("itemImage").addEventListener("change", async () => {
  const file = $("itemImage").files && $("itemImage").files[0];
  const targetId = imageUploadTargetId;
  imageUploadTargetId = null;
  if (!file || !targetId) return;

  const item = data.find(x => x.id === targetId);
  if (item) {
    const uploaded = await saveItemImage(item, file);
    if (uploaded) {
      $("managePanel").style.display = "none";
      $("formTitle").textContent = "Add an Arts Item";
      $("itemName").parentElement.style.display = "";
      $("saveItem").style.display = "";
      $("cancelManage").textContent = "Cancel";
      $("imageUploadHelp").textContent = "Choose a JPG, PNG or WebP image. Larger images are compressed automatically before upload.";
    }
  }
});

/* Welcome popup followed by the app-install popup */
let deferredInstallPrompt = null;

function appIsInstalled() {
  // The native Android APK exposes this bridge so its WebView is recognised
  // as an already-installed app and never shows the PWA install prompt.
  try {
    if (window.PKKMCASApp &&
        typeof window.PKKMCASApp.isInstalled === "function" &&
        window.PKKMCASApp.isInstalled()) {
      return true;
    }
  } catch (error) {
    console.warn("Could not detect the Android app wrapper:", error);
  }

  // Detect an installed PWA opened in its standalone app window.
  return window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  $("installOverlay").style.display = "none";
});

function closeWelcome() {
  $("welcomeOverlay").style.display = "none";
  if (!appIsInstalled()) {
    $("installOverlay").style.display = "flex";
  }
}

$("welcomeContinue").onclick = closeWelcome;

$("cancelInstallButton").onclick = () => {
  $("installOverlay").style.display = "none";
};

$("installAppButton").onclick = async () => {
  if (appIsInstalled()) {
    $("installHelp").textContent = "PKKMCAS Arts Results is already installed on this device.";
    return;
  }

  const ua = navigator.userAgent || "";
  const isAppleMobile = /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(ua);
  const isSafari = /^((?!chrome|crios|android).)*safari/i.test(ua);

  // Android: show the native install confirmation immediately after the tap.
  if (isAndroid && deferredInstallPrompt) {
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      $("installHelp").textContent = choice && choice.outcome === "accepted"
        ? "Installation started. Follow the confirmation shown by your device."
        : "Installation was cancelled. Tap Install again whenever you are ready.";
    } catch (error) {
      $("installHelp").textContent = "The browser could not open its install prompt. Open this website in Chrome and choose Install app from the browser menu.";
    }
    return;
  }

  // iOS requires the user to confirm Add to Home Screen in Safari.
  if (isAppleMobile) {
    $("installHeading").textContent = "Add PKKMCAS Results to your Home Screen";
    $("installHelp").textContent = isSafari
      ? "1. Tap the Share icon (the square with an upward arrow) in Safari.\n\n2. Scroll the Share menu and tap “Add to Home Screen”.\n\n3. Tap “Add” at the top.\n\nPKKMCAS Arts Results will appear as an app icon on your Home Screen."
      : "Open this same website in Safari. Then tap Share → Add to Home Screen → Add. Apple requires this confirmation; a website cannot install itself automatically.";
    return;
  }

  if (isAndroid) {
    $("installHelp").textContent = "This browser has not made its install prompt available yet. Open this website in Google Chrome, tap the three-dot menu (⋮), choose “Install app” or “Add to Home screen”, then confirm. Wait a few seconds and tap Install again if you have just opened the website.";
    return;
  }

  $("installHelp").textContent = "Open this website in a supported browser and choose “Install app” or “Add to Home Screen” from its menu.";
};

/* Show welcome popup on every fresh page load */
$("welcomeOverlay").style.display = "flex";

/* Register the service worker so the website is installable as a PWA */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(error => {
      console.warn("App service worker registration failed:", error);
    });
  });
}

/* Return to arts items */
function showHome() {
  $("results").style.display = "none";
  $("home").style.display = "block";
  $("congratsOverlay").style.display = "none";
  renderItems();
}

/* Search while typing */
$("itemSearch").addEventListener("input", renderItems);

/* Edit / Manage button */
$("topEdit").onclick = () => authorized(() => {
  $("managePanel").style.display = "block";
  $("itemName").value = "";
  $("itemImage").value = "";
  imageUploadTargetId = null;
  $("imageUploadHelp").textContent = "Choose a JPG, PNG or WebP image. Larger images are compressed automatically before upload.";
  $("formTitle").textContent = "Add an Arts Item";
  $("itemName").parentElement.style.display = "";
  $("saveItem").style.display = "";
  $("cancelManage").textContent = "Cancel";
  editingItemId = null;

  $("formTitle").textContent = "Add an Arts Item";
  $("saveItem").textContent = "Add item";

  $("managePanel").scrollIntoView({
    behavior: "smooth"
  });
});

/* Add arts item */
$("saveItem").onclick = async () => {
  const name = $("itemName").value.trim();
  const imageFile = $("itemImage").files && $("itemImage").files[0];

  if (!name) {
    alert("Please enter an arts item name.");
    return;
  }

  let item;
  if (editingItemId) {
    item = data.find(x => x.id === editingItemId);
    if (item) item.name = name;
  } else {
    item = {
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now()),
      name,
      first: "",
      second: "",
      third: ""
    };
    data.push(item);
  }

  if (!item) return;

  const saved = await persist();
  if (!saved) return;

  $("managePanel").style.display = "none";
  $("itemImage").value = "";
  renderItems();

  if (imageFile) {
    await saveItemImage(item, imageFile);
  }
};

/* Cancel item management */
$("cancelManage").onclick = () => {
  $("managePanel").style.display = "none";
  imageUploadTargetId = null;
  $("formTitle").textContent = "Add an Arts Item";
  $("itemName").parentElement.style.display = "";
  $("saveItem").style.display = "";
  $("cancelManage").textContent = "Cancel";
  $("imageUploadHelp").textContent = "Choose a JPG, PNG or WebP image. Larger images are compressed automatically before upload.";
};

/* Back to all arts items */
$("backHome").onclick = showHome;

/* Edit results */
$("editResults").onclick = () => authorized(() => {
  const item = data.find(x => x.id === selectedId);
  if (!item) return;

  ["first", "second", "third"].forEach((place, index) => {
    $(place).value = item[place] || "";
    $(place + "Group").value = item[place + "Group"] || "";
    $(place + "Score").value =
      item[place + "Score"] ?? [5, 3, 1][index];
  });

  $("resultForm").style.display = "block";

  $("resultForm").scrollIntoView({
    behavior: "smooth"
  });
});

/* Save winners and points */
$("saveResults").onclick = () => {
  const item = data.find(x => x.id === selectedId);
  if (!item) return;

  ["first", "second", "third"].forEach((place, index) => {
    item[place] = $(place).value.trim();
    item[place + "Group"] = $(place + "Group").value;

    item[place + "Score"] = Math.max(
      0,
      Number($(place + "Score").value) || 0
    );

    if (!item[place]) {
      item[place + "Group"] = "";
    }
  });

  persist();

  /* Refresh results without reopening popup */
  openItem(selectedId, false);
};

/* Cancel result editing */
$("cancelResults").onclick = () => {
  $("resultForm").style.display = "none";
};

/* Admin login */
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

      const fn = pendingAction;
      pendingAction = null;

      if (fn) fn();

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

/* Enter key for password */
$("password").addEventListener("keydown", e => {
  if (e.key === "Enter") {
    $("unlock").click();
  }
});

/* Close admin password popup */
$("closeModal").onclick = () => {
  $("passwordModal").style.display = "none";
  pendingAction = null;
};

/* Load shared data from Cloudflare */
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
      Refresh the open results in the background.
      Do not reopen the congratulations popup every 5 seconds.
    */
    if (
      selectedId &&
      $("results").style.display === "block" &&
      $("resultForm").style.display !== "block"
    ) {
      openItem(selectedId, false);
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

/* Initial load and automatic shared-data refresh */
refreshSharedData();
setInterval(refreshSharedData, 5000);
