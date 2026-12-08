/* ============================================================================
   Resources page content.

   Source: the student resource hub written by Runita (WellMindly team), adapted
   to this app: CTAs go to the real WriteMindly / TalkMindly / booking screens,
   claims are checked against what the product does today, and UK/Australia-only
   services are labelled as such. Keep copy plain and non-clinical; avoid the
   banned product words (journey, wellness, mental health, resilience,
   transform, empower). Proper names of outside courses are left as published.
   ========================================================================= */

import leoArt from "../../assets/resources/leo.svg";
import anaArt from "../../assets/resources/ana.svg";
import karimArt from "../../assets/resources/karim.svg";
import tessaArt from "../../assets/resources/tessa.svg";

export const JUMP_LINKS = [
  { id: "res-spot", label: "Spot it" },
  { id: "res-stories", label: "Stories" },
  { id: "res-small", label: "Small things" },
  { id: "res-talk", label: "Talk to a friend" },
  { id: "res-signs", label: "Signs" },
  { id: "res-reset", label: "Reset" },
  { id: "res-myths", label: "Myths" },
  { id: "res-plan", label: "Safety plan" },
  { id: "res-help", label: "Get help" },
  { id: "res-learn", label: "Learn" },
  { id: "res-faq", label: "FAQ" },
] as const;

export const STATS = [
  { value: "2 min", text: "is all a WellMindly check-in takes. No forms to fill in, and nothing to pass or fail." },
  { value: "2 weeks", text: "of feeling flat, numb or constantly worried is a good moment to talk to someone." },
  { value: "1 person", text: "is all you need to tell to get started. A friend, a tutor, a counselor, a doctor." },
  { value: "Any hour", text: "is when WriteMindly is open. Private by default, whatever the time." },
];

export const COMPARISONS = [
  {
    key: "Worry",
    normal: "Nerves before an exam or presentation. It passes once the event is over.",
    act: "Worry that lasts for weeks, feels impossible to switch off, and gets in the way of sleep, food or study.",
  },
  {
    key: "Mood",
    normal: "A flat week after bad news, a poor grade or a fight with a friend.",
    act: "Low mood, tearfulness or numbness for two weeks or more, with no clear way out of it.",
  },
  {
    key: "Homesickness",
    normal: "Missing family and familiar food in the first weeks in a new place.",
    act: "Missing home so strongly that you stop going to class, stop eating properly or stop seeing people.",
  },
  {
    key: "Energy",
    normal: "A burst of motivation after a good day.",
    act: "Days of very little sleep with racing thoughts, big risks or spending, and feeling invincible.",
  },
  {
    key: "Drinking",
    normal: "A few drinks at a social event.",
    act: "Drinking to cope, to sleep or to feel normal, or drinking more than you used to.",
  },
];

export type StoryTone = "teal" | "plum" | "gold" | "rose";

export interface Story {
  id: string;
  tag: string;
  tone: StoryTone;
  title: string;
  art: string;
  artAlt: string;
  notice: string;
  matters: string;
  helps: string[];
  avoid: string[];
}

export const STORIES: Story[] = [
  {
    id: "leo",
    tag: "Overload",
    tone: "teal",
    title: "Leo and the weight of grades",
    art: leoArt,
    artAlt: "A student hunched over a desk at night with books, a laptop and a phone full of unread messages",
    notice:
      "Leo stays in his room to study and turns down invitations. He says he feels sick when he thinks about his workload and often has stomach pain. He cannot concentrate, and he worries his friends are annoyed with him for never coming out.",
    matters:
      "Worrying about grades is normal. Worry that takes over your body and your sleep means the load has got too heavy, and pulling away from people makes it heavier. Leo holds himself to a very high standard and fears being judged for struggling, which makes asking for help harder.",
    helps: [
      "Ask how he is doing and listen.",
      "Offer options without pushing.",
      "Ask what would be useful to him.",
      "Offer to go with him to student support or help him find the right support.",
    ],
    avoid: [
      "Saying everyone gets stressed.",
      "Dragging him to events.",
      "Sending him back to family only, when that relationship may be difficult.",
    ],
  },
  {
    id: "ana",
    tag: "Low mood",
    tone: "plum",
    title: "Ana, far from home",
    art: anaArt,
    artAlt: "A student sitting on a bed on a rainy day, with a small picture of home on the wall and a packed suitcase",
    notice:
      "Ana sleeps a lot, has stopped doing things she used to enjoy and cries more than before. She says she misses home. She tells you she is lucky to have her place and does not want anyone at the university to know she is struggling, in case it puts her place at risk.",
    matters:
      "Homesickness on its own is common. Loss of interest, low energy, tearfulness and hopelessness together are a sign she needs more support than a few good days will give her. Ana's fear of speaking up is the biggest risk. In most universities, talking to student support staff does not affect your course, and what you say stays private unless someone's safety is at risk. Check how this works at your own university.",
    helps: [
      "Tell her asking for help is allowed and common.",
      "Invite her for a walk or a meal.",
      "Point her to students from her own country or community.",
      "Offer to sit with her while she contacts student support.",
    ],
    avoid: [
      "Telling her to cheer up.",
      "Comparing her to people who have it worse.",
      "Leaving her alone for days with no check-in.",
    ],
  },
  {
    id: "karim",
    tag: "Hidden struggles",
    tone: "gold",
    title: "Karim keeps a secret",
    art: karimArt,
    artAlt: "A student at a desk with a pill bottle and a glass, a closed padlock in a speech bubble, and an untouched plate",
    notice:
      "Karim has stopped following the care plan he came to university with, and he has not told anyone here about it. Old habits around food are coming back, he has started drinking to cope, and he is falling behind in class. He worries that campus services will not understand his culture or his faith.",
    matters:
      "Secrecy keeps a hard time going. The less he shares, the less support he gets, and the heavier things become. Changing a care plan without talking to the people who set it up carries real risk. Drinking to cope is a change that deserves attention.",
    helps: [
      "Encourage him to talk to the people who set up his care plan before changing anything.",
      "Suggest a faith or chaplaincy contact if that feels safer first.",
      "Remind him that student support teams work with students from every background.",
      "Tell him he can ask for someone who understands his context.",
    ],
    avoid: [
      "Pushing him to tell everyone.",
      "Judging the drinking or the eating.",
      "Promising to keep a safety concern secret.",
    ],
  },
  {
    id: "tessa",
    tag: "Running on empty",
    tone: "rose",
    title: "Tessa, the life of the party",
    art: tessaArt,
    artAlt: "A cheerful student under party lights while a phone beside her shows several missed calls",
    notice:
      "Everyone enjoys Tessa's energy, but lately she takes risks that could get her into trouble. You spot scars on her arms, some old and some that look recent. She covers them quickly, then misses a meetup and stops answering your calls.",
    matters:
      "Very high energy, nonstop talking, little need for sleep and acting on impulse can mean someone is running on empty and heading for a crash. Marks like these can be a sign of self-harm, which some people use to cope with overwhelming feelings. Pulling away after being noticed often comes from shame.",
    helps: [
      "Reach out again, calmly and without judgement.",
      "Say you noticed she went quiet and that you are there.",
      "Do not demand an explanation.",
      "Encourage her to talk to someone she trusts or a support service. If you think she is in immediate danger, use the crisis lines or call emergency services.",
    ],
    avoid: [
      "Reacting with shock or anger.",
      "Treating her as the fun friend only.",
      "Trying to handle this alone.",
    ],
  },
];

export const HABITS = [
  { icon: "users", title: "Belong somewhere", text: "Join one club, society, prayer group or sports team. Turning up to the same room each week builds friendships without much effort." },
  { icon: "heart", title: "Do something that matters to you", text: "Volunteer, learn a skill, make something. Having a reason to get up that is not a deadline helps more than it sounds." },
  { icon: "moon", title: "Sleep", text: "Keep regular sleep and wake times. Keep screens out of the last half hour before bed." },
  { icon: "apple", title: "Food and water", text: "Eat at regular times. Skipped meals make worry and low mood heavier." },
  { icon: "walk", title: "Movement", text: "A short walk counts. Daylight helps mood and sleep." },
  { icon: "chat", title: "People", text: "Aim for one real conversation a day. Say yes to some invitations." },
  { icon: "calendar", title: "Workload", text: "Break big tasks into small ones. Tell a tutor early if deadlines are piling up. Extensions and adjustments exist for a reason." },
  { icon: "wallet", title: "Money", text: "Money stress weighs on everything. Your university's student support or financial aid office can help, so ask early." },
  { icon: "glass", title: "Alcohol", text: "Alcohol feels like relief and often makes worry and low mood heavier the next day." },
  { icon: "phone", title: "Social media", text: "If scrolling leaves you feeling worse, set a limit or mute accounts that drag you down." },
] as const;

export const QUESTS = [
  "Drink water before coffee, once",
  "Take a 10 minute walk in daylight",
  "Message one person you have not spoken to in a while",
  "Put your phone in another room for the last half hour before bed",
  "Eat one proper meal sitting down",
  "Do one thing just because you enjoy it",
];

export const TALK_HELPFUL = [
  "Pick a private, unhurried moment.",
  "Say what you have noticed: “You seem quieter than usual and I wanted to check in.”",
  "Listen more than you speak. Silence is fine.",
  "Ask what would help, then offer to do that one thing.",
  "Offer to go with them to an appointment.",
  "Check in again a few days later.",
];

export const TALK_LESS_HELPFUL = [
  "Saying “cheer up” or “everyone feels like that”.",
  "Pushing them to socialise or talk before they are ready.",
  "Promising to keep a secret if their safety is at risk.",
  "Trying to work out what is wrong with them. You only need to notice and care.",
  "Taking it all on yourself. Bring in support.",
];

export const LINES = [
  "You have seemed quieter lately. Want to grab food?",
  "You do not have to explain. I can just sit here with you.",
  "Do you want advice, or do you want me to listen?",
  "I am worried about you. Can I ask you something straight?",
  "Thank you for telling me. I am not going anywhere.",
  "That sounds really heavy. Tell me as much or as little as you want.",
];

export interface Sign {
  title: string;
  text: string;
  next: string;
  /** Next step points at the crisis page. */
  crisis?: boolean;
  critical?: boolean;
}

export const SIGNS: Sign[] = [
  { title: "Constant worry", text: "A racing mind, restlessness, a tense body, stomach trouble, poor sleep, avoiding things.", next: "Try a reflection with WriteMindly. Slow breathing and steady routines help in the meantime. Tell someone you trust." },
  { title: "Low mood", text: "Sadness or numbness, tiredness, irritability, low confidence, losing interest, trouble concentrating.", next: "Tell one person you trust. A TalkMindly circle or a counselor can help you work out what comes next." },
  { title: "Food habits", text: "Skipping meals, strict food rules, strong guilt after eating, secrecy around meals.", next: "Talk to someone you trust early, before it settles in. A counselor can help you find the right support." },
  { title: "Alcohol and substances", text: "Using to cope or sleep, using more than before, missing commitments, hiding how much.", next: "Talk to a counselor or someone you trust. What you share stays private." },
  { title: "Self-harm", text: "Unexplained marks, covering up, withdrawing, strong emotional swings.", next: "Respond with care, not alarm. Open the crisis lines together.", crisis: true },
  { title: "High-energy stretches", text: "Very little sleep, racing thoughts, nonstop talking, risky choices, feeling unstoppable.", next: "Slow down and talk to someone soon. Stretches like this can drop into a crash." },
  { title: "A critical moment", text: "Talking about being a burden, wanting to disappear, giving things away, saying goodbye.", next: "Take it seriously. Stay with the person and open the crisis lines now.", crisis: true, critical: true },
];

export const GROUNDING = [
  "5 things you can see",
  "4 things you can touch",
  "3 things you can hear",
  "2 things you can smell",
  "1 thing you can taste, or one slow breath",
];

export const ANGLES = [
  "What would you say to a friend who told you this?",
  "What is the evidence for this thought, and what is the evidence against it?",
  "Is there a kinder way to read what happened?",
  "Will this matter in a week? In a year?",
  "What is the smallest next step you can take, even a tiny one?",
  "Are you treating a guess as a fact?",
];

export const MYTHS = [
  { myth: "Self-harm is just attention seeking.", fact: "Most people who self-harm hide it and feel a lot of shame. It is usually a way to cope with feelings that have become too big. Respond with care and not with suspicion." },
  { myth: "It only happens to teenage girls.", fact: "It affects people of every gender and age, including plenty of university students. Assuming who it happens to means missing who needs help." },
  { myth: "Asking if someone is thinking of hurting themselves puts the idea in their head.", fact: "Research does not back this up. Asking directly and calmly usually brings relief. It tells the person that someone can handle the truth." },
  { myth: "If I need help, I must be weak.", fact: "Noticing early and asking is a skill. Students who reach out sooner tend to get back on their feet sooner." },
  { myth: "Talking to someone is only for a crisis.", fact: "You can talk to someone about exam stress, homesickness, a rough week or a feeling you cannot name. Early conversations make the big ones less likely." },
  { myth: "Feeling better happens in a straight line.", fact: "Good weeks and bad weeks mix together. A setback does not cancel your progress, and it is a fine reason to reach out again." },
  { myth: "If I tell the university, it will hurt my place.", fact: "In most universities, student support staff keep what you say private unless someone's safety is at risk, and using support does not count against your course. Check the policy at yours." },
  { myth: "I should be able to handle this alone.", fact: "Nobody is built to carry everything solo. Telling one person makes it lighter, even before anything gets solved." },
];

export const PLAN_STEPS = [
  { label: "My early warning signs", hint: "What do I notice first? Sleep slipping, cancelling plans, going quiet, snapping at people." },
  { label: "Things I can do on my own", hint: "A shower, a walk, music, cooking, a game, breathing, a show I have seen ten times." },
  { label: "People and places that help", hint: "Who feels easy to be around? Where do I feel calmer, even a bit?" },
  { label: "People I can ask for help", hint: "Names and numbers. Two or three, in case one does not pick up." },
  { label: "Services I can contact", hint: "My doctor, my university's student support team, a helpline for my country. Copy numbers from our crisis page." },
  { label: "Making my space safer", hint: "What can I move, lock away or hand to someone for a while? Who can help me do that?" },
  { label: "One reason I want to keep going", hint: "A person, a pet, a place, a plan, a small thing you are curious about. Anything counts." },
];

export const HELP_LADDER = [
  { title: "A person you trust", text: "A friend, a mentor, a lecturer, a family member or someone from your faith community. You do not need the right words. “I have not been doing well lately” is enough." },
  { title: "Your university", text: "Most universities run counselling or student support services, often free and confidential. Many also have a faith team, a disability service and an office that helps with money, housing and academic problems. Ask at student services or check your student portal." },
  { title: "A doctor", text: "Find a doctor you can see near where you study, early in the year, before you need one. They are the right person for anything physical or medical, and they can point you to the right place for the rest." },
  { title: "Helplines and online support", text: "Free, confidential and often open at night. You do not have to be in crisis to call. Our crisis page lists numbers by country.", crisisLink: true },
];

export const BARRIERS = [
  { title: "International students", gets: "In some places struggling emotionally is rarely discussed or is seen as shameful. Language, distance from family and worry about visas or course places add pressure.", helps: "Ask your international office what stays confidential. Look for peer groups from your region. Many campus support teams have staff who speak several languages." },
  { title: "Men", gets: "Pressure to cope alone or look strong.", helps: "Treat asking for help as the sensible move. Some services are built with men in mind, such as CALM in the UK." },
  { title: "Students facing racism or discrimination", gets: "Racism and hostility cause stress, worry and low mood, and can make people wary of services.", helps: "Report incidents if you feel able. Ask for culturally informed support from your university or a community organisation you trust." },
  { title: "Students from faith communities", gets: "Worry that services will not respect their beliefs.", helps: "Ask for someone who is comfortable with faith. Chaplaincy or faith teams can be a first step." },
  { title: "Students who already have support in place", gets: "Fear of being judged, or of losing a place on the course.", helps: "Telling your university early usually opens up adjustments and support. If you have a care plan, stick with it and talk to the people who set it up before changing anything." },
];

export const LEARN_LINKS = [
  { kind: "Short course", title: "Managing Study, Stress and Mental Health at University", text: "A free-to-audit, self-paced course from CurtinX on handling study stress and looking out for yourself and the people around you.", meta: "About 2 weeks, 1 to 3 hours a week", href: "https://www.edx.org/learn/mental-health/curtin-university-managing-study-stress-and-mental-health-at-university" },
  { kind: "Podcast", title: "The Future Of: Self-Injury Recovery", text: "A researcher breaks down common myths about self-injury, what to say when you are not sure how to help, and why getting back on your feet is not a straight line.", meta: "24 minute episode", href: "https://www.curtin.edu.au/news/podcasts/self-injury-recovery/" },
  { kind: "Tool", title: "Beyond Now safety planning", text: "A free web tool and app from Lifeline Australia. Seven steps, and you can print or email your finished plan.", meta: "Works anywhere, written for Australia", href: "https://www.lifeline.org.au/get-help/support-toolkit/safety-planning/beyond-now" },
  { kind: "Website", title: "Act Belong Commit", text: "An Australian campaign built on everyday habits: stay active, belong to a group, and commit to something that matters to you.", meta: "Everyday tips", href: "https://www.actbelongcommit.org.au/" },
  { kind: "Website", title: "International Society for the Study of Self-Injury", text: "Research-backed information on self-injury for people who want to understand it, and for the people around them.", meta: "Reading and research", href: "https://itriples.org/" },
  { kind: "Website", title: "Self-Injury Outreach and Support", text: "Information and support resources for people who self-injure and for friends and family who want to help.", meta: "Support resources", href: "https://sioutreach.org/" },
  { kind: "UK students", title: "Student Minds: get support", text: "Support for students in the UK, including groups for specific communities.", meta: "studentminds.org.uk", href: "https://www.studentminds.org.uk/get-support/" },
  { kind: "Worldwide", title: "Find a Helpline", text: "Verified helplines in most countries. Pick yours and filter by what you need.", meta: "findahelpline.com", href: "https://findahelpline.com/" },
];

export const FAQS = [
  { q: "Is WellMindly a clinical service?", a: "No. WellMindly is a non-clinical space to check in, reflect, talk with other students and book sessions with counselors. It does not diagnose or treat anything. If something needs more than a counselor can offer, we point you to the right help. It is not a crisis service, so use the crisis lines if you are in a critical moment." },
  { q: "Will my university see what I write?", a: "No. WellMindly does not share individual check-ins, messages or identities with your university. Partner campuses see overall trends for large groups of students only." },
  { q: "When should I reach out for more support?", a: "If a low or worried patch has lasted about two weeks, is getting in the way of sleep, food or study, or you are leaning on alcohol to cope, talk to someone. That could be a peer, a counselor, a person you trust or your university's student support team. If you feel unsafe or are thinking about hurting yourself, open the crisis lines straight away." },
  { q: "Do I have to be in crisis to use the crisis lines?", a: "No. They are for anyone who wants to talk, including bad evenings, big decisions and feelings you cannot name. If you are not sure, reach out anyway." },
  { q: "My friend will not talk to me. What now?", a: "Leave the door open. Send a low-pressure message, check in again in a few days and keep it simple. If you are worried about their safety, tell someone who can help, such as a student support service, and use the crisis lines or call emergency services if the risk is immediate. You do not have to carry it alone either." },
  { q: "I am not at a university. Can I use WellMindly?", a: "Yes. Anyone can create a free account to check in, reflect with WriteMindly and join TalkMindly. Sessions with a human counselor are for university students for now. The crisis page is open to everyone, no account needed." },
  { q: "Can I use this page to help someone else?", a: "Yes. The sections on talking to a friend, the signs, and the helplines are written for that. Share the page with someone who might need it." },
];
