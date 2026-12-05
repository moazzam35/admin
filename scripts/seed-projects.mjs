import "dotenv/config";
import prisma from "../lib/prisma.js";

const INITIAL_PROJECTS = [
  {
    title: "Resumate",
    year: "2026",
    role: "Full Stack AI Project",
    desc: "An AI-powered full-stack resume builder and career platform featuring AI resume generation, ATS scoring, keyword matching, professional templates, PDF export, cover letter generation, interview preparation, authentication, and responsive user experiences.",
    tags: [
      "Next.js",
      "React",
      "JavaScript",
      "Tailwind CSS",
      "AI Integration",
      "ATS Analysis",
      "Authentication",
      "PDF Generation",
      "Framer Motion",
      "GSAP",
      "Lucide React",
      "Full Stack",
    ],
    demo: "https://resumate-rouge-xi.vercel.app/",
    code: "https://github.com/moazzam35/resume_bulider",
    num: "02",
    color: "#5B4B8A",
    sortOrder: 0,
  },
  {
    title: "Aristocraft",
    year: "2026",
    role: "Full Stack project",
    desc: "A premium full-stack furniture e-commerce platform featuring secure authentication, product catalog, shopping cart, wishlist, order management, admin dashboard, responsive design, smooth animations, and a modern luxury shopping experience.",
    tags: [
      "Next.js",
      "React",
      "Tailwind CSS",
      "Prisma",
      "PostgreSQL",
      "Neon",
      "Authentication",
      "Admin Dashboard",
      "Zustand",
      "Framer Motion",
      "GSAP",
      "Full Stack",
    ],
    demo: "https://aristocraft-nine.vercel.app/",
    code: "https://github.com/moazzam35/aristocraft",
    num: "01",
    color: "#004b47",
    sortOrder: 1,
  },
  {
    title: "Wheelzy",
    year: "2026",
    role: "Full Stack project",
    desc: "A luxury full-stack automotive marketplace featuring authentication, vehicle listings, advanced search, responsive UI, premium animations, admin management, and a modern user experience inspired by real-world car platforms.",
    tags: [
      "Next.js",
      "React",
      "Tailwind CSS",
      "Prisma",
      "PostgreSQL",
      "Authentication",
      "Admin Panel",
      "Framer Motion",
      "GSAP",
      "Responsive Design",
      "Full Stack",
    ],
    demo: "https://wheelzy-seven.vercel.app/",
    code: "https://github.com/moazzam35/wheelzy",
    num: "02",
    color: "#6366f1",
    sortOrder: 2,
  },
  {
    title: "Roomora",
    year: "2026",
    role: "Full Stack project",
    desc: "A full-stack hotel management and booking platform allowing users to browse rooms, view availability, select accommodations, and manage bookings, with an admin dashboard for room, reservation, and user management.",
    tags: [
      "Next.js",
      "React",
      "JavaScript",
      "MongoDB",
      "Tailwind CSS",
      "Authentication",
      "Authorization",
      "Admin Dashboard",
      "CRUD",
      "Booking System",
      "Full Stack",
    ],
    demo: "",
    code: "https://github.com/moazzam35/Roomora",
    num: "03",
    color: "#B56B45",
    sortOrder: 3,
  },
  {
    title: "CareVista",
    year: "2026",
    role: "Full Stack project",
    desc: "A full-stack hospital management system designed to streamline patient, doctor, and appointment management with role-based access, administrative workflows, database-backed CRUD operations, and a responsive admin dashboard.",
    tags: [
      "Next.js",
      "React",
      "JavaScript",
      "MongoDB",
      "Tailwind CSS",
      "Authentication",
      "RBAC",
      "Admin Dashboard",
      "CRUD",
      "Appointment Management",
      "Full Stack",
    ],
    demo: "",
    code: "https://github.com/moazzam35/CareVista",
    num: "04",
    color: "#2F6B73",
    sortOrder: 4,
  },
  {
    title: "Wheelzy Dashboard",
    year: "2026",
    role: "Frontend Developer",
    desc: "A modern luxury car marketplace admin dashboard featuring analytics, vehicle management, responsive UI, dark/light theme support, smooth animations, and a premium enterprise-level experience.",
    tags: [
      "Next.js",
      "Tailwind CSS",
      "Framer Motion",
      "Dashboard UI",
      "Dark Mode",
      "Responsive Design",
      "Admin Panel",
      "UI/UX",
    ],
    demo: "https://wheelzy-dashboard.vercel.app/",
    code: "https://github.com/moazzam35/wheelzy_Dashboard",
    num: "03",
    color: "#1c9c7d",
    sortOrder: 5,
  },
  {
    title: "ShopCraft",
    year: "2024",
    role: "Frontend Developer",
    desc: "A feature-rich e-commerce application with product browsing, shopping cart, state management, and responsive UI built from scratch using React.",
    tags: [
      "React.js",
      "E-commerce",
      "State Management",
      "Cart System",
      "Responsive Design",
    ],
    demo: "https://moazzam35.github.io/ShopCraft/#/",
    code: "https://github.com/moazzam35/ShopCraft",
    num: "04",
    color: "#1a9e6e",
    sortOrder: 6,
  },
  {
    title: "Country Cards",
    year: "2024",
    role: "Frontend Developer",
    desc: "Interactive country explorer powered by REST Countries API featuring live search, region filtering, routing, and dark mode.",
    tags: ["React.js", "REST API", "Data Fetching", "Routing", "Dark Mode"],
    demo: "https://moazzam35.github.io/country-cards",
    code: "https://github.com/moazzam35/country-cards",
    num: "05",
    color: "#f59e0b",
    sortOrder: 7,
  },
  {
    title: "CRUD Manager",
    year: "2024",
    role: "Frontend Developer",
    desc: "A CRUD application featuring REST API integration, Axios, form validation, and efficient state-driven data management.",
    tags: ["React.js", "Axios", "REST API", "CRUD Operations", "Form Handling"],
    demo: "https://moazzam35.github.io/crud/",
    code: "https://github.com/moazzam35/crud",
    num: "06",
    color: "#ef4444",
    sortOrder: 8,
  },
  {
    title: "Pokémon Data",
    year: "2024",
    role: "Frontend Developer",
    desc: "An interactive Pokédex powered by PokéAPI with fast searching, filtering, responsive layouts, and optimized rendering for large datasets.",
    tags: ["React.js", "PokéAPI", "Search", "Filtering", "Performance"],
    demo: "https://moazzam35.github.io/pokemon-data/",
    code: "https://github.com/moazzam35/pokemon-data",
    num: "07",
    color: "#10b981",
    sortOrder: 9,
  },
];

// Adds any missing showcase project without touching or duplicating existing
// rows. Each new project is appended in the order declared above and becomes
// visible on the public portfolio. Safe to run more than once.
async function seed() {
  const highest = await prisma.project.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  let nextOrder = (highest?.sortOrder ?? -1) + 1;
  let created = 0;

  for (const p of INITIAL_PROJECTS) {
    const existing = await prisma.project.findFirst({
      where: { title: { equals: p.title, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) {
      console.log(`Already present, skipped: ${p.title}`);
      continue;
    }

    await prisma.project.create({
      data: {
        ...p,
        image: p.image ?? null,
        published: true,
        sortOrder: nextOrder,
        num: String(nextOrder + 1).padStart(2, "0"),
      },
    });
    nextOrder += 1;
    created += 1;
  }

  const total = await prisma.project.count();
  console.log(`Seed complete: ${created} created, ${total} projects total.`);
}

seed()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
