import ChapterSection from "@/components/ChapterSection";
import Closing from "@/components/Closing";
import Cursor from "@/components/Cursor";
import ECG from "@/components/ECG";
import Footer from "@/components/Footer";
import Hero from "@/components/Hero";
import HUD from "@/components/HUD";
import Metrics from "@/components/Metrics";
import Nav from "@/components/Nav";
import Platform from "@/components/Platform";
import Preloader from "@/components/Preloader";
import Process from "@/components/Process";
import SceneMount from "@/components/SceneMount";
import ScrollEngine from "@/components/ScrollEngine";
import { chapters } from "@/content/chapters";

export default function Home() {
  return (
    <>
      <Preloader />
      <ScrollEngine />
      <SceneMount />
      <Cursor />
      <Nav />
      <HUD />
      <main className="relative z-10">
        <Hero />
        {chapters.map((c) => (
          <ChapterSection key={c.id} chapter={c} extra={c.id === "heart" ? <ECG /> : undefined} />
        ))}
        <Process />
        <Platform />
        <Metrics />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
