import { useEffect } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "@/components/Layout";
import Landing from "@/pages/Landing";
import Record from "@/pages/Record";
import Results from "@/pages/Results";
import Dashboard from "@/pages/Dashboard";
import Interview from "@/pages/Interview";
import { InterviewSummary, InterviewHistory } from "@/pages/InterviewViews";
import { api } from "@/lib/api";

function App() {
  useEffect(() => { api.get("/").catch(() => {}); }, []);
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
            <Route path="/interview" element={<Interview />} />
            <Route path="/interview/session/:sessionId" element={<InterviewSummary />} />
            <Route path="/interview/history" element={<InterviewHistory />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </div>
  );
}

export default App;
