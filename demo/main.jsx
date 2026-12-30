import { createRoot } from "react-dom/client";
import Portal from "../shared/ui/Portal";
import * as demo from "./store.mjs";
import "../shared/ui/style.css";
createRoot(document.getElementById("root")).render(
  <Portal primary="doctor" demo={demo} />,
);
