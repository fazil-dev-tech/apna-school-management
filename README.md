<div align="center">

<img src="docs/assets/hero-banner.svg" alt="APNA SCHOOL Management System — Crystal Glass School Administration Portal" width="100%" />

<br />

# 🎓 APNA SCHOOL Management System

### Modern Crystal Glass School Administration Portal

[![Live Demo](https://img.shields.io/badge/Live_Portal-GitHub_Pages-5A3FFF?style=for-the-badge&logo=github&logoColor=white)](https://fazil-dev-tech.github.io/apna-school-management/)
[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/)
[![CSS3](https://img.shields.io/badge/Crystal_Glass-CSS3_v3.0-1572B6?style=for-the-badge&logo=css3&logoColor=white)](css/styles.css)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/)
[![Supabase](https://img.shields.io/badge/Supabase-SQL_Backend-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](supabase/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](LICENSE)

<p>
  <a href="https://fazil-dev-tech.github.io/apna-school-management/"><strong>Launch Live Portal</strong></a> •
  <a href="#-dedicated-portals"><strong>Role Portals</strong></a> •
  <a href="#-architecture"><strong>Architecture</strong></a> •
  <a href="#-getting-started"><strong>Getting Started</strong></a> •
  <a href="#-development-team"><strong>Team</strong></a>
</p>

</div>

---

**APNA SCHOOL** is a comprehensive, responsive school administration web suite styled with a **Crystal Glass UI v3.0** design system (`css/tokens.css` & `css/styles.css`). It connects Administrators, Faculty, Students, Parents, and Developers through dedicated role-aware dashboards, digital fee receipt verification, attendance, marks, timetables, and school communications.

---

## 🏛️ Dedicated Portals

| Portal | Key Modules & Pages | Entry Points |
|---|---|---|
| 🛠️ **Admin Dashboard** | System settings, fee receipt verification, timetable scheduling, student & faculty management, circulars | [`admin-dashboard.html`](admin-dashboard.html), [`verify-receipt.html`](verify-receipt.html), [`fees.html`](fees.html) |
| 👨‍🏫 **Faculty Portal** | Attendance tracking, marks entry, subject management, timetable & circular publishing | [`faculty-dashboard.html`](faculty-dashboard.html), [`attendance.html`](attendance.html), [`marks.html`](marks.html) |
| 🎒 **Student Hub** | Student timetable, exam marks, fee status, attendance summary, and school message board | [`student-dashboard.html`](student-dashboard.html), [`student-marks.html`](student-marks.html), [`student-timetable.html`](student-timetable.html) |
| 👨‍👩‍👧 **Parent Portal** | Fee payment tracking, academic performance monitoring, and campus announcements | [`parent-dashboard.html`](parent-dashboard.html), [`circulars.html`](circulars.html) |
| 🧑‍💻 **Developer Docs** | Internal engineering documentation and developer diagnostics dashboard | [`developer-dashboard.html`](developer-dashboard.html), [`dev-docs.html`](dev-docs.html) |

---

## 🧭 Architecture

```mermaid
flowchart LR
  Users["Admin · Faculty · Student · Parent"] --> Login["Role Login (login.html)"]
  Login --> Portals["Crystal Glass Dashboards (HTML5 + CSS3 v3.0)"]
  Portals --> ClientJS["Modular Client Controllers (js/)"]
  ClientJS --> DB["Supabase PostgreSQL & Auth (supabase/)"]
```

---

## 🚀 Getting Started

```bash
# Clone the repository
git clone https://github.com/fazil-dev-tech/apna-school-management.git
cd apna-school-management

# Serve locally with any static HTTP server (e.g., Python or VS Code Live Server)
python -m http.server 8080
```

Then visit `http://localhost:8080` or open the hosted version at [fazil-dev-tech.github.io/apna-school-management](https://fazil-dev-tech.github.io/apna-school-management/).

---

## 👥 Development Team

- **Mohamed Fazil Pasha** ([@fazil-dev-tech](https://github.com/fazil-dev-tech))
- **Manjunatha K**
- **Rohan Bhushan**

Under the guidance of **Dr. Kavitha H** — Siddaganga Institute of Technology

---

<div align="center">
  <sub>Distributed under the <a href="LICENSE">MIT License</a> · See <a href="PROJECT_DETAILS.md">PROJECT_DETAILS.md</a> for extended specs.</sub>
</div>
