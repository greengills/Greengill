// GREENGILLINK Portfolio Application
// Password required for Artist Upload & Delete mode: "Snail.shell"
// Supports Firebase Storage/Firestore when configured, with automatic localStorage fallback so it works immediately out of the box.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js";

const ARTIST_PASSWORD = "Snail.shell";
const STORAGE_KEY = "greengillink_artworks_v1";

// Optional: Replace with your Firebase project config for cloud multi-device persistence
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
};

const useFirebase = firebaseConfig.apiKey !== "YOUR_API_KEY";
let db = null;
let storage = null;

if (useFirebase) {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    storage = getStorage(app);
}

// Default starter artworks using local SVG assets
const DEFAULT_ARTWORKS = [
    {
        id: "sample-1",
        title: "Mossy Gill Study",
        category: "digital",
        imageUrl: "assets/sample-digital.svg",
        storagePath: ""
    },
    {
        id: "sample-2",
        title: "Snail Shell Ink Sketch",
        category: "traditional",
        imageUrl: "assets/sample-traditional.svg",
        storagePath: ""
    }
];

let allArtworks = [];
let currentFilter = "portfolio";
let isOwner = sessionStorage.getItem("greengillink_artist_auth") === "true";

// DOM Elements
const menuToggle = document.getElementById("menu-toggle");
const menuDropdown = document.getElementById("menu-dropdown");
const galleryGrid = document.getElementById("gallery-grid");
const galleryHeading = document.getElementById("gallery-heading");
const adminPanel = document.getElementById("admin-panel");
const ownerLoginBtn = document.getElementById("owner-login-btn");
const logoutBtn = document.getElementById("logout-btn");
const uploadForm = document.getElementById("upload-form");

// Modal Elements
const loginModal = document.getElementById("login-modal");
const loginForm = document.getElementById("login-form");
const loginCancel = document.getElementById("login-cancel");
const passwordInput = document.getElementById("artist-password");
const loginError = document.getElementById("login-error");

// Lightbox Elements
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxTitle = document.getElementById("lightbox-title");
const lightboxCategory = document.getElementById("lightbox-category");
const lightboxClose = document.getElementById("lightbox-close");

function updateAuthUI() {
    adminPanel.style.display = isOwner ? "block" : "none";
    ownerLoginBtn.style.display = isOwner ? "none" : "inline-block";
    renderGallery();
}

// Dropdown Menu Toggle
menuToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    menuDropdown.classList.toggle("show");
});

window.addEventListener("click", () => {
    menuDropdown.classList.remove("show");
});

// Category Filter Selection ("portfolio", "digital", "traditional")
menuDropdown.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
        menuDropdown.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentFilter = btn.dataset.filter;
        galleryHeading.textContent = currentFilter === "portfolio" ? "Portfolio" : currentFilter;
        renderGallery();
    });
});

// Artist Login Modal Flow
ownerLoginBtn.addEventListener("click", () => {
    loginError.textContent = "";
    passwordInput.value = "";
    loginModal.classList.add("open");
    passwordInput.focus();
});

loginCancel.addEventListener("click", () => {
    loginModal.classList.remove("open");
});

loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (passwordInput.value === ARTIST_PASSWORD) {
        isOwner = true;
        sessionStorage.setItem("greengillink_artist_auth", "true");
        loginModal.classList.remove("open");
        updateAuthUI();
    } else {
        loginError.textContent = "Incorrect password.";
    }
});

logoutBtn.addEventListener("click", () => {
    isOwner = false;
    sessionStorage.removeItem("greengillink_artist_auth");
    updateAuthUI();
});

// Lightbox Controls
lightboxClose.addEventListener("click", () => lightbox.classList.remove("open"));
lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) lightbox.classList.remove("open");
});

function openLightbox(art) {
    lightboxImg.src = art.imageUrl;
    lightboxImg.alt = art.title;
    lightboxTitle.textContent = art.title;
    lightboxCategory.textContent = art.category;
    lightbox.classList.add("open");
}

// Helper: Read File as Data URL for local mode
function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

// Upload Artwork
uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isOwner) return;

    const title = document.getElementById("art-title").value.trim();
    const category = document.getElementById("art-category").value;
    const file = document.getElementById("art-file").files[0];
    const status = document.getElementById("upload-status");
    const submitBtn = document.getElementById("upload-submit");

    if (!file) return;

    submitBtn.disabled = true;
    status.textContent = "Uploading...";

    try {
        if (useFirebase) {
            const storagePath = `artworks/${Date.now()}_${file.name}`;
            const storageRef = ref(storage, storagePath);
            await uploadBytes(storageRef, file);
            const imageUrl = await getDownloadURL(storageRef);

            await addDoc(collection(db, "artworks"), {
                title,
                category,
                imageUrl,
                storagePath,
                createdAt: serverTimestamp()
            });
        } else {
            const imageUrl = await fileToDataUrl(file);
            const newArt = {
                id: `art-${Date.now()}`,
                title,
                category,
                imageUrl,
                storagePath: ""
            };
            allArtworks.unshift(newArt);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(allArtworks));
        }

        uploadForm.reset();
        status.textContent = "Artwork uploaded!";
        await loadArtworks();
    } catch (err) {
        status.textContent = "Upload failed: " + err.message;
    } finally {
        submitBtn.disabled = false;
    }
});

// Load Artworks
async function loadArtworks() {
    if (useFirebase) {
        const q = query(collection(db, "artworks"), orderBy("createdAt", "desc"));
        const snapshot = await getDocs(q);
        allArtworks = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    } else {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            allArtworks = JSON.parse(saved);
        } else {
            allArtworks = [...DEFAULT_ARTWORKS];
            localStorage.setItem(STORAGE_KEY, JSON.stringify(allArtworks));
        }
    }
    renderGallery();
}

// Render Gallery
function renderGallery() {
    galleryGrid.innerHTML = "";
    const filtered = currentFilter === "portfolio"
        ? allArtworks
        : allArtworks.filter((art) => art.category === currentFilter);

    if (filtered.length === 0) {
        galleryGrid.innerHTML = '<p style="color: #8a9985;">No artworks in this category yet.</p>';
        return;
    }

    filtered.forEach((art) => {
        const card = document.createElement("div");
        card.className = "art-card";
        card.innerHTML = `
            <img src="${art.imageUrl}" alt="${art.title}" loading="lazy">
            <div class="art-info">
                <div class="art-title">${art.title}</div>
                <div class="art-category">${art.category}</div>
                ${isOwner ? `
                    <div class="card-actions">
                        <button class="btn-danger delete-btn" data-id="${art.id}" data-path="${art.storagePath || ""}">Delete</button>
                    </div>
                ` : ""}
            </div>
        `;

        card.addEventListener("click", (e) => {
            if (e.target.closest(".delete-btn")) return;
            openLightbox(art);
        });

        galleryGrid.appendChild(card);
    });

    if (isOwner) {
        document.querySelectorAll(".delete-btn").forEach((btn) => {
            btn.addEventListener("click", async (e) => {
                e.stopPropagation();
                if (!confirm("Delete this artwork permanently?")) return;
                const { id, path } = btn.dataset;
                try {
                    if (useFirebase) {
                        await deleteDoc(doc(db, "artworks", id));
                        if (path) await deleteObject(ref(storage, path));
                    } else {
                        allArtworks = allArtworks.filter((item) => item.id !== id);
                        localStorage.setItem(STORAGE_KEY, JSON.stringify(allArtworks));
                    }
                    await loadArtworks();
                } catch (err) {
                    alert("Delete failed: " + err.message);
                }
            });
        });
    }
}

updateAuthUI();
loadArtworks();
