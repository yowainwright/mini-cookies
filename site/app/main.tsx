import { createRoot } from "react-dom/client";
import "./main.css";
import App from "./App";

const container = document.getElementById("root");
if (!container) throw new Error("Missing site root");
const root = createRoot(container);
root.render(<App />);
