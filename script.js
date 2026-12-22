/*
  Minnano Consultancy BD
  1) Create a Supabase project.
  2) Paste the Project URL and anon/public key below.
  3) Run schema.sql in Supabase SQL Editor.
  4) Create an admin user in Supabase Authentication, then promote that user
     by running the SQL instruction in SETUP.txt.
  Never put a Supabase service_role key in this browser JavaScript.
*/

const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_PUBLIC_KEY";
const WHATSAPP_NUMBER = ""; // Example: 8801XXXXXXXXX (digits only)

const configured = SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_") && SUPABASE_ANON_KEY.length > 20;
const db = configured && window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const $ = (id) => document.getElementById(id);
$("year").textContent = new Date().getFullYear();

const menuBtn = $("menuBtn");
const navLinks = $("navLinks");
menuBtn.addEventListener("click", () => navLinks.classList.toggle("open"));
navLinks.querySelectorAll("a").forEach(a => a.addEventListener("click", () => navLinks.classList.remove("open")));

if (WHATSAPP_NUMBER) {
  $("whatsappLink").href = `https://wa.me/${WHATSAPP_NUMBER}`;
} else {
  $("whatsappLink").href = "https://wa.me/";
  $("whatsappLink").addEventListener("click", e => {
    if (!WHATSAPP_NUMBER) {
      e.preventDefault();
      alert("Please add Minnano's official WhatsApp number in script.js.");
    }
  });
}

function showMessage(id, message, isError = false) {
  const el = $(id);
  if (el) {
    el.textContent = message;
    el.style.color = isError ? "#b4232e" : "#21814d";
  }
}

$("studentForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const student = {
    name: String(form.get("name")).trim(),
    phone: String(form.get("phone")).trim(),
    email: String(form.get("email") || "").trim() || null,
    interest: String(form.get("interest")).trim(),
    message: String(form.get("message") || "").trim() || null
  };
  if (!db) {
    showMessage("registrationMessage", "Database is not connected yet. The administrator must configure Supabase first.", true);
    return;
  }
  const button = event.currentTarget.querySelector("button");
  button.disabled = true;
  button.textContent = "Submitting...";
  const { error } = await db.from("students").insert(student);
  button.disabled = false;
  button.textContent = "Submit Registration →";
  if (error) {
    showMessage("registrationMessage", "Could not submit right now. Please contact the office directly.", true);
    console.error(error);
    return;
  }
  event.currentTarget.reset();
  showMessage("registrationMessage", "Thank you! Your registration has been received.");
});

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

async function loadPublicContent() {
  if (!db) return;
  const [courses, stories, gallery] = await Promise.all([
    db.from("courses").select("id,title,level,description").eq("published", true).order("created_at", { ascending: false }),
    db.from("stories").select("id,title,content,image_url").eq("published", true).order("created_at", { ascending: false }),
    db.from("gallery").select("id,image_url,caption").order("created_at", { ascending: false })
  ]);
  if (!courses.error && courses.data.length) {
    $("courseList").innerHTML = courses.data.map(c => `
      <article class="card"><span class="card-icon">あ</span><small>${escapeHTML(c.level || "COURSE")}</small>
      <h3>${escapeHTML(c.title)}</h3><p>${escapeHTML(c.description)}</p></article>`).join("");
  }
  if (!stories.error && stories.data.length) {
    $("storyList").innerHTML = stories.data.map(s => `
      <article class="card">${s.image_url ? `<img src="${escapeHTML(s.image_url)}" alt="" loading="lazy" style="width:100%;height:150px;object-fit:cover;margin-bottom:14px">` : ""}
      <h3>${escapeHTML(s.title)}</h3><p>${escapeHTML(s.content)}</p></article>`).join("");
  }
  if (!gallery.error && gallery.data.length) {
    $("galleryList").innerHTML = gallery.data.map(g => `
      <figure class="gallery-tile"><img src="${escapeHTML(g.image_url)}" alt="${escapeHTML(g.caption || "Minnano gallery image")}" loading="lazy">
      ${g.caption ? `<figcaption><p>${escapeHTML(g.caption)}</p></figcaption>` : ""}</figure>`).join("");
  }
}
loadPublicContent();

// Admin authentication and dashboard
function setAdminView(session) {
  $("loginPanel").hidden = !!session;
  $("dashboard").hidden = !session;
  $("setupNotice").hidden = !!session || !!db;
  if (session) $("adminWelcome").textContent = `Signed in: ${session.user.email}`;
}

async function verifyAdmin(session) {
  const { data, error } = await db.from("profiles").select("role").eq("id", session.user.id).maybeSingle();
  if (error || !data || data.role !== "admin") {
    await db.auth.signOut();
    setAdminView(null);
    showMessage("loginMessage", "This account does not have administrator access.", true);
    return false;
  }
  setAdminView(session);
  await refreshDashboard();
  return true;
}

async function refreshDashboard() {
  const [students, courses, stories, gallery] = await Promise.all([
    db.from("students").select("*").order("created_at", { ascending: false }),
    db.from("courses").select("*").order("created_at", { ascending: false }),
    db.from("stories").select("*").order("created_at", { ascending: false }),
    db.from("gallery").select("*").order("created_at", { ascending: false })
  ]);
  if (students.error || courses.error || stories.error || gallery.error) {
    console.error(students.error, courses.error, stories.error, gallery.error);
    showMessage("loginMessage", "Could not load dashboard data. Check schema.sql and database policies.", true);
    return;
  }
  $("studentCount").textContent = students.data.length;
  $("courseCount").textContent = courses.data.length;
  $("storyCount").textContent = stories.data.length;

  $("studentsTable").innerHTML = students.data.length ? students.data.map(s => `
    <tr><td>${escapeHTML(s.name)}</td><td>${escapeHTML(s.phone)}</td><td>${escapeHTML(s.interest)}</td>
    <td>${new Date(s.created_at).toLocaleDateString()}</td>
    <td><button class="delete-btn" data-delete-student="${s.id}">Delete</button></td></tr>`).join("")
    : '<tr><td colspan="5">No registrations yet.</td></tr>';

  $("adminCourses").innerHTML = renderAdminItems(courses.data, "course");
  $("adminStories").innerHTML = renderAdminItems(stories.data, "story");
  $("adminGallery").innerHTML = renderAdminItems(gallery.data, "gallery");
}

function renderAdminItems(items, type) {
  if (!items.length) return '<p class="form-message">Nothing published yet.</p>';
  return items.map(item => `<div class="admin-list-item"><span>${escapeHTML(item.title || item.caption || item.image_url)}</span>
    <button class="delete-btn" data-delete-${type}="${item.id}">Delete</button></div>`).join("");
}

$("loginBtn").addEventListener("click", async () => {
  if (!db) {
    showMessage("loginMessage", "Supabase is not configured. Follow SETUP.txt first.", true);
    return;
  }
  const email = $("adminEmail").value.trim();
  const password = $("adminPassword").value;
  if (!email || !password) {
    showMessage("loginMessage", "Enter your email and password.", true);
    return;
  }
  $("loginBtn").disabled = true;
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  $("loginBtn").disabled = false;
  if (error) {
    showMessage("loginMessage", error.message, true);
    return;
  }
  await verifyAdmin(data.session);
});

$("logoutBtn").addEventListener("click", async () => {
  await db.auth.signOut();
  setAdminView(null);
});

if (db) {
  db.auth.getSession().then(({ data }) => {
    if (data.session) verifyAdmin(data.session);
    else setAdminView(null);
  });
  db.auth.onAuthStateChange((_event, session) => {
    if (!session) setAdminView(null);
  });
} else {
  $("setupNotice").hidden = false;
  $("setupNotice").textContent = "Supabase is not connected yet. Add your project URL and anon key in script.js, then follow SETUP.txt.";
}

$("courseForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!db) return;
  const f = new FormData(e.currentTarget);
  const { error } = await db.from("courses").insert({
    title: String(f.get("title")).trim(), level: String(f.get("level") || "").trim(),
    description: String(f.get("description")).trim(), published: true
  });
  if (error) return alert("Could not publish course: " + error.message);
  e.currentTarget.reset(); await refreshDashboard(); await loadPublicContent();
});

$("storyForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!db) return;
  const f = new FormData(e.currentTarget);
  const { error } = await db.from("stories").insert({
    title: String(f.get("title")).trim(), content: String(f.get("content")).trim(),
    image_url: String(f.get("image_url") || "").trim() || null, published: true
  });
  if (error) return alert("Could not publish story: " + error.message);
  e.currentTarget.reset(); await refreshDashboard(); await loadPublicContent();
});

$("galleryForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!db) return;
  const f = new FormData(e.currentTarget);
  const { error } = await db.from("gallery").insert({
    image_url: String(f.get("image_url")).trim(), caption: String(f.get("caption") || "").trim()
  });
  if (error) return alert("Could not add image: " + error.message);
  e.currentTarget.reset(); await refreshDashboard();
});

$("admin").addEventListener("click", async e => {
  const target = e.target;
  const tasks = [
    ["delete-student", "students"], ["delete-course", "courses"],
    ["delete-story", "stories"], ["delete-gallery", "gallery"]
  ];
  for (const [attr, table] of tasks) {
    const id = target.getAttribute(`data-${attr}`);
    if (id) {
      if (!confirm("Delete this record? This cannot be undone.")) return;
      const { error } = await db.from(table).delete().eq("id", id);
      if (error) alert("Delete failed: " + error.message);
      await refreshDashboard();
      if (table === "courses" || table === "stories") await loadPublicContent();
      return;
    }
  }
});
