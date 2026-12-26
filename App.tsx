import React, { Suspense, lazy } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import LatentField from './components/LatentField';
import PassRail from './components/PassRail';
import ProjectSection from './components/ProjectSection';
import MoreWork from './components/MoreWork';
import RecordSection from './components/RecordSection';
import Contact from './components/Contact';
import BackToTop from './components/BackToTop';
import { PROJECTS } from './constants';
import { IN_SEASON, dismissCard } from './xmas/season';

// Decoration only: if it fails to load, the site carries on without it.
const Xmas = lazy(() => import('./xmas/Xmas').catch(() => { dismissCard(); return { default: () => null }; }));

const App: React.FC = () => (
  <>
    <a href="#work" className="skip">Skip to projects</a>
    <LatentField />
    <Navbar />
    <Hero />
    <PassRail />
    <main id="work">
      {PROJECTS.map((p, i) => <ProjectSection key={p.slug} project={p} index={i} />)}
      <MoreWork />
      <RecordSection />
    </main>
    <Contact />
    <BackToTop />
    {IN_SEASON && <Suspense fallback={null}><Xmas /></Suspense>}
  </>
);

export default App;
