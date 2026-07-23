import { useEffect, useState } from "react";
import axios from "axios";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import "./App.css";

function App() {
  const [user, setUserState] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("qltbkt_session") || "null");
    } catch {
      return null;
    }
  });

  const setUser = (nextUser) => {
    setUserState(nextUser);

    if (nextUser) {
      sessionStorage.setItem("qltbkt_session", JSON.stringify(nextUser));
    } else {
      sessionStorage.removeItem("qltbkt_session");
    }
  };

  useEffect(() => {
    if (user?.session_token) {
      axios.defaults.headers.common.Authorization = `Bearer ${user.session_token}`;
    } else {
      delete axios.defaults.headers.common.Authorization;
    }
  }, [user?.session_token]);

  if (!user) {
    return <Login setUser={setUser} />;
  }

  return <Dashboard user={user} setUser={setUser} />;
}

export default App;
