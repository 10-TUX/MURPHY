import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import HomePage from "./pages/HomePage";

const RepositoryPage = lazy(() => import("./pages/RepositoryPage"));

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/repository"
          element={
            <Suspense
              fallback={
                <main
                  style={{
                    minHeight: "100vh",
                    display: "grid",
                    placeItems: "center",
                    background: "#949d7d",
                    color: "#171a16",
                    fontFamily: '"Courier New", monospace',
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    fontSize: "12px",
                  }}
                >
                  &gt; BOOTING WORKSPACE...
                </main>
              }
            >
              <RepositoryPage />
            </Suspense>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
