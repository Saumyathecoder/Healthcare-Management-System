import Portal from "../../../shared/ui/Portal";
export default async function Page({ params }) {
  const { path = [] } = await params;
  return <Portal primary="doctor" entry={path.join("/")} />;
}
