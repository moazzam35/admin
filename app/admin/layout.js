import AdminNav from "./components/admin-nav";

export const metadata = {
  title: "Reviews Admin | Moazzam Portfolio",
  description: "Secure admin management dashboard for portfolio reviews and testimonials.",
};

export default function AdminLayout({ children }) {
  return (
    <div className="admin-shell">
      <AdminNav />
      {children}
    </div>
  );
}
