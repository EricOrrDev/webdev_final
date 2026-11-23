"use client";

import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
	palette: {
		mode: "light",
		primary: {
			main: "#2563eb",
			light: "#60a5fa",
			dark: "#1d4ed8",
		},
		secondary: {
			main: "#10b981",
			light: "#34d399",
			dark: "#059669",
		},
		background: {
			default: "#f8fafc",
			paper: "#ffffff",
		},
	},
	typography: {
		fontFamily: "inherit",
	},
	shape: {
		borderRadius: 12,
	},
});

export default theme;
