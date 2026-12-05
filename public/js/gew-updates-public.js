import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getFirestore, collection, query, where, getDocs
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const configured = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("PASTE_");
const app = configured ? initializeApp(firebaseConfig) : null;
const db = app ? getFirestore(app) : null;

const esc = value => String(value || "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

const dateText = value => value?.toDate
  ? value.toDate().toLocaleDateString("en-IN", {
      day: "numeric", month: "short", year: "numeric"
    })
  : "";

function safeImageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function card(post) {
  const image = safeImageUrl(post.imageUrl);
  return `
    <article class="gew-update-card">
      ${image ? `<img class="gew-update-image" src="${esc(image)}" alt="${esc(post.title)}" loading="lazy">` : ""}
      <div class="gew-update-body">
        <div class="gew-update-meta">
          <span class="gew-update-category">${esc(post.category || "Company News")}</span>
          <span>${dateText(post.createdAt)}</span>
        </div>
        <h3>${esc(post.title)}</h3>
        <p>${esc(post.description)}</p>
      </div>
    </article>`;
}

async function load(target, max = 3, category = "") {
  const element = document.getElementById(target);
  if (!element) return;

  if (!configured) {
    element.textContent = "Firebase setup is required before posts can appear.";
    return;
  }

  element.textContent = "Loading updates…";

  try {
    const request = query(
      collection(db, "gewUpdates"),
      where("published", "==", true)
    );

    const snapshot = await getDocs(request);

    let posts = snapshot.docs.map(item => item.data());

    if (category) {
      posts = posts.filter(post => post.category === category);
    }

    posts.sort((a, b) =>
      (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
    );

    posts = posts.slice(0, max);

    element.innerHTML = posts.length
      ? posts.map(card).join("")
      : '<div class="gew-updates-empty">No updates published yet. Please check back soon.</div>';

  } catch (error) {
    console.error("GEW Updates error:", error);
    element.textContent = "Updates are temporarily unavailable. Please try again later.";
  }
}

window.GEWUpdates = { load };

document.querySelectorAll(".gew-filter").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".gew-filter").forEach(item => {
      item.classList.toggle("active", item === button);
    });
    load("all-updates-list", 60, button.dataset.category || "");
  });
});

load("home-updates-list", 3);
load("all-updates-list", 60);
