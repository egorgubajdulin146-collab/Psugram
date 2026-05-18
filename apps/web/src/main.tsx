import React from "react";
import ReactDOM from "react-dom/client";
import { MantineProvider, createTheme } from "@mantine/core";
import App from "./App";
import "@mantine/core/styles.css";
import "./styles/theme.css";
import "./styles/app.css";

const theme = createTheme({
  fontFamily: '"SF Pro Display", "Manrope", "Segoe UI", sans-serif',
  headings: {
    fontFamily: '"SF Pro Display", "Manrope", "Segoe UI", sans-serif',
    fontWeight: "750"
  },
  primaryColor: "psuBlue",
  defaultRadius: "md",
  colors: {
    psuBlue: [
      "#e8f7ff",
      "#cdefff",
      "#9adfff",
      "#64ceff",
      "#39bfff",
      "#19b2f5",
      "#0498d8",
      "#0078ad",
      "#065f89",
      "#0b506f"
    ]
  }
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="dark">
      <App />
    </MantineProvider>
  </React.StrictMode>
);
