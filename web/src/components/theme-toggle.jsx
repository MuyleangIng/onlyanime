import { useEffect } from "react";
import { LaptopMinimal, Moon, Sun } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setTheme } from "@/store/preferences-slice";

function resolveTheme(theme) {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme) {
  const root = document.documentElement;
  const resolved = resolveTheme(theme);

  if (theme === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", theme);
  }

  root.style.colorScheme = resolved;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", resolved === "dark" ? "#090a0e" : "#fffaf7");
  }
}

export function ThemeToggle() {
  const dispatch = useDispatch();
  const theme = useSelector((state) => state.preferences.theme);

  useEffect(() => {
    applyTheme(theme);

    if (theme !== "system") return undefined;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncTheme = () => applyTheme("system");
    media.addEventListener("change", syncTheme);
    return () => media.removeEventListener("change", syncTheme);
  }, [theme]);

  return (
    <Select onValueChange={(value) => dispatch(setTheme(value))} value={theme}>
      <SelectTrigger className="h-11 w-full min-w-0 rounded-2xl bg-background/65">
        <div className="flex items-center gap-2">
          {theme === "dark" ? <Moon className="size-4" /> : null}
          {theme === "light" ? <Sun className="size-4" /> : null}
          {theme === "system" ? <LaptopMinimal className="size-4" /> : null}
          <SelectValue placeholder="Theme" />
        </div>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="system">System</SelectItem>
        <SelectItem value="light">Light</SelectItem>
        <SelectItem value="dark">Dark</SelectItem>
      </SelectContent>
    </Select>
  );
}
