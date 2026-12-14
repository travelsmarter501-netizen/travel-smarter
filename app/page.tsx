import FAQ from "./components/FAQ";
import { HomeAudienceProvider } from "./components/home/HomeAudience";
import HomeBottomCta from "./components/home/HomeBottomCta";
import HomePricing from "./components/home/HomePricing";
import HomeProblems from "./components/home/HomeProblems";
import HomeMotion from "./components/home/HomeMotion";
import HomeLogoIntro from "./components/home/HomeLogoIntro";
import HeroC from "./components/home/landing/HeroC";
import HomeAbout from "./components/home/landing/HomeAbout";
import HomeHowExample from "./components/home/landing/HomeHowExample";

/**
 * Homepage (landing redesign, December 2026): hero (what it is, the three cities, the start button with the price, a real plan) / the
 * situations it solves / how it works and the free example for each city with its guide preview / the price ticket / who we are / FAQ /
 * footer (Header and Footer live in layout.tsx). Every start button opens a new questionnaire (/planner?new=1, with the city when one
 * was chosen); the floating start bar (HomeBottomCta) exists on this page only.
 *
 * The hero is design C (destinations + product), chosen by the owner on 2026-12-13. Designs A and B, and the switch between the three,
 * are kept outside the app in docs/landing-review-2026-12-13/reference-hero-a-b/ (main project folder).
 */
export default function Home() {

  return (
    <main className="theme-brand home-page">
      <HomeLogoIntro />
      <HomeAudienceProvider>
        <HeroC />
        <HomeProblems />
        <HomeHowExample />
        <HomePricing />
        <HomeAbout />
        <FAQ />
        <HomeBottomCta />
        <HomeMotion />
      </HomeAudienceProvider>
    </main>
  );
}
