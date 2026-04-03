import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import { store } from "@/store";

const isLocalhost = ["localhost", "127.0.0.1"].includes(window.location.hostname);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    if (isLocalhost) {
      navigator.serviceWorker.getRegistrations()
        .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
        .catch(() => {});

      if ("caches" in window) {
        caches.keys()
          .then((keys) =>
            Promise.all(keys.filter((key) => key.startsWith("onlyanime-")).map((key) => caches.delete(key))),
          )
          .catch(() => {});
      }

      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>,
);
