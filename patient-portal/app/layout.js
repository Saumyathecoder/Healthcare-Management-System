import "@fontsource-variable/inter/index.css";
import "../../shared/ui/style.css";
export const metadata = {
  title: "CareBridge | Patient portal",
  description: "Appointments, consultations and medical records",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
