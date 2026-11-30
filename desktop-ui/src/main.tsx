import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { installLocalApiBridge } from "./lib/localApiBridge";
import { ErrorBoundary } from "./components/ErrorBoundary";
import App from "./App";
import "./index.css";

installLocalApiBridge();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
