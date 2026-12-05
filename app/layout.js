import "./globals.css";
import "./admin/admin.css";

export const metadata = {
  title: "Admin Portal | Moazzam Portfolio",
  description: "Secure admin management console for Moazzam portfolio.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
