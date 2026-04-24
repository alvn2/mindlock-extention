// MindLock — Blocked Page Script (external file, CSP compliant)

// ===== STATS — read directly from chrome.storage.local =====
(async function () {
  try {
    const status = await chrome.storage.local.get([
      'isLocked', 'lockEndTime', 'lockStartTime', 'blockedDomains'
    ]);
    const endTime = status.lockEndTime;
    const startTime = status.lockStartTime;
    if (!endTime) return;

    document.getElementById('sites-count').textContent = (status.blockedDomains || []).length;

    const unlockDate = new Date(endTime).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric'
    });
    document.getElementById('unlock-date').textContent = unlockDate;

    function updateCountdown() {
      const now = Date.now();
      const remaining = Math.max(0, endTime - now);
      const daysRemaining = Math.floor(remaining / (1000 * 60 * 60 * 24));
      const hoursRemaining = Math.floor((remaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutesRemaining = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
      const secondsRemaining = Math.floor((remaining % (1000 * 60)) / 1000);
      const daysLocked = startTime ? Math.floor((now - startTime) / (1000 * 60 * 60 * 24)) : 0;

      document.getElementById('days-remaining').textContent =
        daysRemaining + 'd ' + String(hoursRemaining).padStart(2,'0') + 'h ' +
        String(minutesRemaining).padStart(2,'0') + 'm ' +
        String(secondsRemaining).padStart(2,'0') + 's';
      document.getElementById('days-locked').textContent = daysLocked;
    }

    updateCountdown();
    setInterval(updateCountdown, 1000);
  } catch (e) {
    console.error('MindLock stats error:', e);
  }
})();

// ===== EDUCATIONAL CARDS =====
const CARDS = [
  {
    cat: 'science',
    title: 'The Dopamine Loop You Just Triggered',
    body: `Your brain didn't want that site. It wanted the <strong>anticipation</strong> of it. Dopamine fires hardest <em>before</em> the reward — the scroll, the search, the click. That spike of craving you felt? That was dopamine already at work, before you saw anything at all.<br><br>This is called a <strong>variable reward loop</strong> — the same mechanism in slot machines. Unpredictable rewards release more dopamine than predictable ones. Social feeds and porn are engineered around this. The algorithm <em>is the addiction.</em>`,
    footer: '— Wolfram Schultz, Neuroscience of Reward Prediction'
  },
  {
    cat: 'science',
    title: 'Your Prefrontal Cortex vs Your Limbic System',
    body: `Right now, two parts of your brain are fighting. Your <strong>limbic system</strong> — ancient, fast, emotional — generated the urge. Your <strong>prefrontal cortex</strong> — slow, rational, uniquely human — set up this blocker.<br><br>You essentially made a deal with your future self. Past-you made the rule. Present-you is the one who has to live by it. The blocker exists because you already <em>knew</em> this moment would come. Past-you was right.`,
    footer: '— Kahneman, Thinking Fast and Slow (System 1 vs System 2)'
  },
  {
    cat: 'science',
    title: 'Neuroplasticity: You Are Literally Rewiring Right Now',
    body: `Every time you resist an urge, you're not just "not doing the thing." You're <strong>physically weakening the neural pathway</strong> that leads to it. Neurons that fire together wire together — and the reverse is also true. Neurons that stop firing together start unwiring.<br><br>30 days of resistance doesn't just break a habit. It starts building a different brain. The craving will get quieter. Not because you got stronger — because the circuit got weaker.`,
    footer: "— Hebb's Law, 1949"
  },
  {
    cat: 'science',
    title: 'The Urge Surfing Technique',
    body: `Psychologist Alan Marlatt discovered that cravings behave like waves — they build, peak, and pass, usually within <strong>15–20 minutes</strong> without reinforcement.<br><br>"Urge surfing" means you observe the craving without acting on it. Notice where you feel it in your body. Notice it rise. Then watch it fall. You don't fight the wave — you ride it.<br><br>Every urge you surf without acting on it makes the next one slightly smaller.`,
    footer: '— Alan Marlatt, Mindfulness-Based Relapse Prevention'
  },
  {
    cat: 'philosophy',
    title: 'Stoic Lesson: You Are Not Your Impulses',
    body: `Marcus Aurelius wrote in his private journal: <em>"You have power over your mind, not outside events."</em> He wrote this to himself — a Roman emperor who could have had literally anything. He still had to remind himself daily.<br><br>The Stoics called the gap between impulse and action the <strong>hegemonikon</strong> — the governing faculty. That gap is where your freedom lives. You are not the urge. You are the one who <em>notices</em> the urge.`,
    footer: '— Marcus Aurelius, Meditations, Book VI'
  },
  {
    cat: 'philosophy',
    title: 'Ulysses and the Sirens',
    body: `Ulysses knew the Sirens' song would make him want to jump overboard. So before he got close, he had his crew <strong>tie him to the mast</strong> and fill their own ears with wax.<br><br>He didn't trust present-Ulysses to make the right call in the moment. So past-Ulysses made the decision for him in advance. That's exactly what this blocker is. You tied yourself to the mast. <em>That was the smart move.</em>`,
    footer: '— Homer, The Odyssey'
  },
  {
    cat: 'philosophy',
    title: 'Seneca on Wasted Time',
    body: `"It is not that we have a short time to live, but that we waste a great deal of it." Seneca wrote this around 49 AD. He was talking about the Roman equivalent of doom-scrolling — gossip, spectacle, distraction engineered to consume attention.<br><br>He said the solution was simple and brutal: <strong>treat time like the finite, precious resource it actually is.</strong> You cannot get back the hours. The clock is the one thing that doesn't care who you are.`,
    footer: '— Seneca, On the Shortness of Life'
  },
  {
    cat: 'philosophy',
    title: 'Viktor Frankl: The Last Human Freedom',
    body: `Viktor Frankl survived four Nazi concentration camps, including Auschwitz. He wrote that even in conditions of total external control, there was one thing that could never be taken:<br><br><strong>"The last of the human freedoms — to choose one's attitude in any given set of circumstances."</strong><br><br>If he could choose in that environment, you can choose right now. This moment is smaller than that. You already know what the better choice is.`,
    footer: "— Viktor Frankl, Man's Search for Meaning, 1946"
  },
  {
    cat: 'strategy',
    title: 'Why Willpower Is the Wrong Strategy',
    body: `Willpower is a depletable resource — study after study (Baumeister et al.) shows that self-control depletes across the day like a battery. Trying to "just resist" is fighting on the hardest possible terrain.<br><br>The better strategy: <strong>reduce the number of times you need willpower at all.</strong> Change your environment so the decision never happens. That's what this blocker does. You're not relying on in-the-moment willpower. You pre-committed. That's the move.`,
    footer: '— Baumeister, Ego Depletion Research (2000)'
  },
  {
    cat: 'strategy',
    title: 'The 10-Minute Rule',
    body: `When an urge hits, commit to waiting <strong>10 minutes</strong> before acting on it. Set a timer if you need to. During those 10 minutes, do literally anything else — water, walk, one push-up.<br><br>What you'll find: most urges dissolve on their own. The wave peaks and crashes. If after 10 minutes you still feel it strongly, wait another 10. You're not suppressing the urge — you're watching it expire on its own.`,
    footer: '— BJ Fogg, Tiny Habits'
  },
  {
    cat: 'strategy',
    title: 'Identity-Based Habits',
    body: `James Clear's core insight in Atomic Habits: <strong>the most effective behavior change starts with identity, not outcomes.</strong><br><br>Don't say "I want to stop watching porn." Say "I am someone who doesn't watch porn." Don't say "I'm trying to quit social media." Say "I'm not a person who scrolls for entertainment."<br><br>Every time you resist, you cast a vote for that identity. <em>You're building evidence of who you are.</em>`,
    footer: '— James Clear, Atomic Habits (2018)'
  },
  {
    cat: 'strategy',
    title: 'The Replacement Protocol',
    body: `Cold turkey works poorly because your brain hates a vacuum. When you remove a behavior, the neural pathway doesn't disappear — it waits. You need to <strong>replace the function</strong>, not just eliminate the behavior.<br><br>Ask: what was that site giving you? Stimulation? Escape? Rest? Find a source of that thing that doesn't cost you. A 20-minute walk hits dopamine. A hard workout hits it harder. Even cold water on your face resets the nervous system.`,
    footer: '— Charles Duhigg, The Power of Habit (2012)'
  },
  {
    cat: 'strategy',
    title: "Deep Work: The Skill You're Actually Building",
    body: `Cal Newport argues that the ability to focus without distraction is <strong>becoming one of the rarest and most valuable skills in the modern economy</strong>. Most people are losing it. Their brains are being rewired toward shallow, reactive thinking by constant context-switching.<br><br>Every session of deep, focused work trains the opposite. You're not just blocking websites. You're rebuilding a cognitive capability that compounds over time.`,
    footer: '— Cal Newport, Deep Work (2016)'
  }
];

let currentCat = 'all';
let currentIndex = 0;
let filteredCards = [];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function renderCard() {
  if (!filteredCards.length) return;
  const card = filteredCards[currentIndex];
  const container = document.getElementById('card-container');
  const div = document.createElement('div');
  div.className = 'card';
  const catEl = document.createElement('div');
  catEl.className = 'card-category';
  catEl.textContent = card.cat;
  const titleEl = document.createElement('div');
  titleEl.className = 'card-title';
  titleEl.textContent = card.title;
  const bodyEl = document.createElement('div');
  bodyEl.className = 'card-body';
  const parser = new DOMParser();
  const parsed = parser.parseFromString('<div>' + card.body + '</div>', 'text/html');
  const nodes = parsed.body.firstChild.childNodes;
  Array.from(nodes).forEach(function(node) { bodyEl.appendChild(document.importNode(node, true)); });
  const footerEl = document.createElement('div');
  footerEl.className = 'card-footer';
  footerEl.textContent = card.footer;
  div.appendChild(catEl);
  div.appendChild(titleEl);
  div.appendChild(bodyEl);
  div.appendChild(footerEl);
  container.innerHTML = '';
  container.appendChild(div);
}

function setCategory(cat) {
  currentCat = cat;
  filteredCards = cat === 'all'
    ? shuffle(CARDS)
    : shuffle(CARDS.filter(function(c) { return c.cat === cat; }));
  currentIndex = 0;
  document.querySelectorAll('.edu-tab').forEach(function(t) {
    t.classList.toggle('active', t.dataset.cat === cat);
  });
  renderCard();
}

document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('back-btn').addEventListener('click', function() {
    window.location.href = 'about:blank';
  });

  document.querySelectorAll('.edu-tab').forEach(function(tab) {
    tab.addEventListener('click', function() { setCategory(tab.dataset.cat); });
  });

  document.getElementById('next-btn').addEventListener('click', function() {
    currentIndex = (currentIndex + 1) % filteredCards.length;
    renderCard();
  });

  filteredCards = shuffle(CARDS);
  renderCard();
});
