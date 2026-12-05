import LoginForm from "./admin/components/login-form";

export const metadata = {
  title: "Admin Terminal | Moazzam Portfolio",
  description: "Secure admin management console for Moazzam portfolio.",
};

export default function RootPage() {
  return (
    <div className="admin-shell">
      <LoginForm />
    </div>
  );
}
