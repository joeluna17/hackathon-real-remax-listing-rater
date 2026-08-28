"use client";

import { createTheme } from "@mui/material/styles";

/**
 * Design language mirrored from heyleo.com (REAL).
 *
 * The defining traits, measured off the live site rather than guessed:
 *   - Deep navy #050E3D as the primary surface and action colour
 *   - Pill geometry: border-radius 9999px was by far the most common value on the page
 *   - Flat. Effectively no shadows; separation comes from 1px #DDDEE4 hairlines
 *   - Inter throughout
 *
 * Token values are duplicated into the @theme block in app/globals.css so Tailwind utilities and
 * MUI components resolve to the same palette. Change one, change the other.
 * Full reference and usage rules: DESIGN.md
 */

export const BRAND = {
  navy: "#050E3D",
  navy800: "#1E2650",
  navy700: "#283058",
  navy600: "#373E64",
  indigo: "#5E6FDF",
  indigoDark: "#4553B8",
  ink: "#1D1D1D",
  slate: "#3C4659",
  muted: "#727272",
  border: "#DDDEE4",
  borderStrong: "#CECED2",
  canvas: "#F7F8FA",
  surface: "#FFFFFF",
  good: "#1B8A5A",
  // MUI's computed error.light for #C0392B. Used as the warning colour so cautionary states sit
  // in the same red family as failures rather than introducing a separate amber hue.
  warn: "#CC6055",
  bad: "#C0392B",
} as const;

export const theme = createTheme({
  cssVariables: true,
  palette: {
    primary: { main: BRAND.navy, dark: "#02081F", light: BRAND.navy700 },
    secondary: { main: BRAND.indigo, dark: BRAND.indigoDark },
    success: { main: BRAND.good },
    warning: { main: BRAND.warn },
    error: { main: BRAND.bad },
    divider: BRAND.border,
    background: { default: BRAND.canvas, paper: BRAND.surface },
    text: { primary: BRAND.ink, secondary: BRAND.muted },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: "var(--font-inter), Inter, system-ui, -apple-system, sans-serif",
    h1: { fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.02em" },
    h2: { fontSize: "1.0625rem", fontWeight: 600, letterSpacing: "-0.01em" },
    button: { fontWeight: 600 },
  },
  components: {
    /*
     * Frosted surfaces. The translucency is faithful to the source — rgba(255,255,255,.5/.9)
     * were its two most common backgrounds — while the soft shadow is a deliberate departure
     * from its flatness. Both stay subtle: this should read as depth, not as a glass effect.
     */
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: 16,
          backgroundImage: "none",
          background: "var(--glass-fill)",
          backdropFilter: "blur(var(--glass-blur)) saturate(1.5)",
          WebkitBackdropFilter: "blur(var(--glass-blur)) saturate(1.5)",
          border: "1px solid var(--glass-edge)",
          boxShadow: "var(--shadow-card)",
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { textTransform: "none", fontWeight: 600, borderRadius: 9999, padding: "9px 20px" },
      },
    },
    // Pill chips with hairline outlines are the site's dominant small component.
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 9999, fontWeight: 500 },
        outlined: { borderColor: BRAND.border },
      },
    },
    /*
     * Dialogs opt out of the glass treatment. They are the most text-dense surface in the app,
     * and DESIGN.md's own rule is that reading-heavy blocks stay opaque — a frosted panel behind
     * several hundred words measurably costs legibility.
     */
    MuiDialog: {
      styleOverrides: {
        paper: {
          background: BRAND.surface,
          backdropFilter: "none",
          WebkitBackdropFilter: "none",
          border: `1px solid ${BRAND.border}`,
          boxShadow: "var(--shadow-raised)",
        },
      },
    },
    MuiTextField: { defaultProps: { size: "small" } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 9999,
          // Inputs stay opaque: text on a blurred backdrop is measurably harder to read.
          backgroundColor: BRAND.surface,
          "& fieldset": { borderColor: BRAND.border },
          "&:hover fieldset": { borderColor: BRAND.borderStrong },
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: { root: { borderRadius: 9999, backgroundColor: "#EDEEF2" } },
    },
    MuiAlert: { styleOverrides: { root: { borderRadius: 12 } } },
  },
});
