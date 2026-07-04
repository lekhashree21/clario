import { useEffect } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "@/components/Layout";
import Landing from "@/pages/Landing";
import Record from "@/pages/Record";
import Results from "@/pages/Results";
import Dashboard from "@/pages/Dashboard";
import { api } from "@/lib/api";

function App() {
  useEffect(() => {
    // warm the api
    api.get("/").catch(() => {});
  }, []);

  return (
    <div className="App">
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/record" element={<Record />} />
            <Route path="/results/:id" element={<Results />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/history" element={<Dashboard withTable />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </div>
  );
}

export default App;
