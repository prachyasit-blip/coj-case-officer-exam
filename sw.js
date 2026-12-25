const CACHE_NAME = 'coj-exam-prep-v12';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './styles/main.css',
  './data/syllabus.js',
  './data/questions.js',
  './data/questionsExtra.js',
  './data/questionsMastery.js',
  './data/questionsPro.js',
  './data/questionsCivilCode.js',
  './data/questionsDeepPart1.js',
  './data/questionsDeepPart2A.js',
  './data/questionsDeepPart2B.js',
  './data/questionsMaster500.js',
  './data/questionsMaster600.js',
  './data/supplementaryAddons.js',
  './data/blitzTraps.js',
  './data/confusablePairs.js',
  './data/interviewPartC.js',
  './data/summaries.js',
  './data/summariesPart1.js',
  './data/summariesPart2.js',
  './data/lawLookup.js',
  './data/flashcards.js',
  './data/podcasts.js',
  './data/studyPlan.js',
  './data/rpgData.js',
  './js/utils.js',
  './js/rpg.js',
  './js/storage.js',
  './js/app.js',
  './js/views/dashboard.js',
  './js/views/rpg.js',
  './js/views/exam.js',
  './js/views/qbank.js',
  './js/views/notes.js',
  './js/views/flashcards.js',
  './js/views/podcasts.js',
  './js/views/finalPrep.js',
  './js/views/planner.js',
  './js/views/settings.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
