import "./setup";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { CATALOG_URL } from "./config";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App catalogUrl={CATALOG_URL} />
  </StrictMode>,
);
