import LoginForm from "../admin/components/login-form";

export const metadata = {
  title: "Admin Login | Moazzam Portfolio",
  description: "Secure login portal for portfolio administration.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function LoginPage() {
  return (
    <div className="admin-shell">
      <LoginForm />
    </div>
  );
}

