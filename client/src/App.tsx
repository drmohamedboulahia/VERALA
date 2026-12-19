import { DirectionProvider } from "@radix-ui/react-direction";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AppStateProvider } from "./contexts/AppState";
import { getLanguageDirection, syncDocumentDirection } from "./i18n";
import Consultation from "./pages/Consultation";
import Dashboard from "./pages/Dashboard";
import History from "./pages/History";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Offline from "./pages/Offline";
import Recommendation from "./pages/Recommendation";
import Settings from "./pages/Settings";
function Router() { return <Switch><Route path="/" component={Landing} /><Route path="/login" component={Login} /><Route path="/app" component={Dashboard} /><Route path="/consultation" component={Consultation} /><Route path="/recommendation/:id" component={Recommendation} /><Route path="/history" component={History} /><Route path="/offline" component={Offline} /><Route path="/settings" component={Settings} /><Route path="/404" component={NotFound} /><Route component={NotFound} /></Switch>; }
function App() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const dir = getLanguageDirection(language);

  useEffect(() => {
    syncDocumentDirection(language);
  }, [language]);

  return (
    <ErrorBoundary>
      <DirectionProvider dir={dir}>
        <ThemeProvider defaultTheme="light">
          <TooltipProvider>
            <AppStateProvider>
              <Toaster />
              <Router />
            </AppStateProvider>
          </TooltipProvider>
        </ThemeProvider>
      </DirectionProvider>
    </ErrorBoundary>
  );
}
export default App;
