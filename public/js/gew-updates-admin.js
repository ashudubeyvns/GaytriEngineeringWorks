import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  initializeFirestore, collection, addDoc, getDocs, query, orderBy,
  deleteDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const status = $("status");
const loginStatus = $("login-status");

if (!firebaseConfig.apiKey || firebaseConfig.apiKey.includes("PASTE_")) {
  loginStatus.textContent = "Firebase configuration is incomplete.";
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { experimentalForceLongPolling: true });

  $("login-form").addEventListener("submit", async event => {
    event.preventDefault();
    loginStatus.textContent = "Signing in…";
    try {
      await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
      loginStatus.textContent = "";
    } catch (error) {
      loginStatus.textContent = "Sign-in failed: " + error.message;
    }
  });

  onAuthStateChanged(auth, user => {
    $("login-form").hidden = !!user;
    $("editor").hidden = !user;
    if (user) loadPosts();
  });

  $("logout").addEventListener("click", async () => {
    try {
      await signOut(auth);
      status.textContent = "Signed out.";
    } catch (error) {
      status.textContent = error.message;
    }
  });

  $("image-url").addEventListener("change", () => {
    const preview = $("image-preview");
    preview.replaceChildren();
    const value = $("image-url").value.trim();
    if (!value) return;

    try {
      const url = new URL(value);
      if (url.protocol !== "https:") throw new Error("HTTPS required");
      const img = document.createElement("img");
      img.src = url.href;
      img.alt = "Image preview";
      img.loading = "lazy";
      img.style.cssText = "max-width:100%;max-height:220px;border-radius:10px";
      preview.append(img);
      img.onerror = () => { preview.textContent = "Image preview unavailable. Check the URL."; };
    } catch {
      preview.textContent = "Please enter a valid HTTPS image URL.";
    }
  });

  $("publish").addEventListener("click", async () => {
    const title = $("title").value.trim();
    const description = $("description").value.trim();
    const imageInput = $("image-url").value.trim();

    if (!title || !description) {
      status.textContent = "Title and description are required.";
      return;
    }

    let imageUrl = "";
    if (imageInput) {
      try {
        const url = new URL(imageInput);
        if (url.protocol !== "https:") throw new Error();
        imageUrl = url.href;
      } catch {
        status.textContent = "Please enter a valid HTTPS image URL.";
        return;
      }
    }

    $("publish").disabled = true;
    status.textContent = "Publishing…";

    try {
      const token = await auth.currentUser.getIdToken();
      const postId = crypto.randomUUID();
      const projectId = firebaseConfig.projectId;

      const response = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:commit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({
            writes: [{
              update: {
                name: `projects/${projectId}/databases/(default)/documents/gewUpdates/${postId}`,
                fields: {
                  title: { stringValue: title },
                  description: { stringValue: description },
                  category: { stringValue: $("category").value },
                  location: { stringValue: $("location").value.trim() },
                  imageUrl: { stringValue: imageUrl },
                  published: { booleanValue: true },
                  createdAt: { timestampValue: new Date().toISOString() },
                  createdBy: { stringValue: auth.currentUser.uid }
                }
              },
              currentDocument: { exists: false }
            }]
          })
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || `Firestore HTTP ${response.status}`);
      }

      $("title").value = "";
      $("description").value = "";
      $("location").value = "";
      $("image-url").value = "";
      $("image-preview").replaceChildren();
      status.textContent = "Update published successfully.";
      status.textContent = "Update published successfully.";
      loadPosts();
    } catch (error) {
      status.textContent = "Could not publish: " + error.message;
    } finally {
      $("publish").disabled = false;
    }
  });

  async function loadPosts() {
    const list = $("admin-posts");
    list.textContent = "Loading…";

    try {
      const snapshot = await getDocs(
        query(collection(db, "gewUpdates"), orderBy("createdAt", "desc"))
      );

      list.replaceChildren();

      if (snapshot.empty) {
        list.textContent = "No posts yet.";
        return;
      }

      snapshot.forEach(post => {
        const data = post.data();
        const item = document.createElement("div");
        item.className = "gew-admin-item";

        const title = document.createElement("span");
        title.textContent = data.title || "Untitled";

        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Delete";

        button.addEventListener("click", async () => {
          if (!confirm("Delete this update permanently?")) return;
          button.disabled = true;
          try {
            await deleteDoc(doc(db, "gewUpdates", post.id));
            await loadPosts();
          } catch (error) {
            status.textContent = "Delete failed: " + error.message;
            button.disabled = false;
          }
        });

        item.append(title, button);
        list.append(item);
      });
    } catch (error) {
      list.textContent = "Could not load posts: " + error.message;
    }
  }
}
