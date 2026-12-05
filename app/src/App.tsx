import { useState } from "react";
import type { Diagnosis } from "./lib/api";
import Home from "./screens/Home";
import Doctor from "./screens/Doctor";
import Result from "./screens/Result";

// The app is the plant doctor: home → photo → diagnosis.
type Screen = { name: "home" } | { name: "doctor"; plantName?: string } | { name: "result"; diagnosis: Diagnosis; plantName: string };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const go = (s: Screen) => {
    window.scrollTo(0, 0);
    setScreen(s);
  };

  switch (screen.name) {
    case "home":
      return <Home onDoctor={() => go({ name: "doctor" })} />;
    case "doctor":
      return (
        <Doctor
          plantName={screen.plantName}
          onBack={() => go({ name: "home" })}
          onResult={(diagnosis, plantName) => go({ name: "result", diagnosis, plantName })}
        />
      );
    case "result":
      return (
        <Result
          diagnosis={screen.diagnosis}
          plantName={screen.plantName}
          onBack={() => go({ name: "home" })}
          onAgain={() => go({ name: "doctor", plantName: screen.plantName })}
        />
      );
  }
}
