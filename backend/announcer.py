"""
announcer.py - announcement logic for The Yellow Line (human-in-the-loop, train-state aware)

Platform states (set by the operator for now, later by the train schedule).
Each state has its OWN announcement wording (see MESSAGES):
  none          no train nearby      -> crowd-management wording (spread out, keep walkways clear)
  approaching   train arriving soon  -> edge-safety wording (stand behind the yellow line)
  at_platform   train at platform    -> boarding-safety wording (let people alight, mind the gap)
A staff alert (screen only, never spoken) is also shown when there is no train and the platform is crowded.

Announcement flow in every state
  idle      no crowding; nothing to announce
  prompt    crowding detected; waiting for the operator to press Confirm or Skip
  cooldown  operator has acted (announced or skipped); no new prompt for a while

Rules
  * Nothing is spoken until the operator confirms (unless AUTO_ANNOUNCE is True).
  * One confirmation = one spoken announcement. No automatic repeats.
  * At most MAX_ANNOUNCEMENTS_PER_APPROACH announcements per platform state.
  * Speech stops immediately when density falls, the crowd clears or the train state changes.
"""
import subprocess
import sys
import threading

# Spoken text, by platform state and density level (the operator confirms before it plays)
MESSAGES = {
    "none": {
        "moderate": "Attention passengers. The platform is getting crowded. Please move along the platform and keep the walkways clear.",
        "critical": "Attention passengers. The platform is very crowded. Please move to less crowded areas and follow the instructions of railway staff.",
    },
    "approaching": {
        "moderate": "Attention passengers. A train is arriving. Please stand behind the yellow line and keep away from the platform edge.",
        "critical": "Urgent. A train is arriving. Passengers, please step back from the platform edge immediately.",
    },
    "at_platform": {
        "moderate": "Attention passengers. Please let others get off the train before you board, and mind the gap between the train and the platform.",
        "critical": "Attention passengers. Please do not rush or push while boarding. Allow passengers to get off first and mind the gap.",
    },
}
ANNOUNCEMENTS = MESSAGES["approaching"]      # kept so older imports still work

# Shown to station staff on screen only (never spoken)
STAFF_ALERTS = {
    "moderate": "Crowd building on the platform. Station staff advised to observe.",
    "critical": "Heavy crowding on the platform. Deploy staff to manage the crowd.",
}

TRAIN_STATES = ("none", "approaching", "at_platform")
LEVEL_RANK = {"low": 0, "moderate": 1, "critical": 2}

COOLDOWN_SECONDS = 30
MAX_ANNOUNCEMENTS_PER_APPROACH = 2
AUTO_ANNOUNCE = False        # True = speak without waiting for the operator

# Speech runs in a separate lightweight Python process so it can be killed instantly.
_TTS_SCRIPT = (
    "import sys, pyttsx3\n"
    "e = pyttsx3.init()\n"
    "e.setProperty('rate', 145)\n"
    "e.setProperty('volume', 1.0)\n"
    "v = e.getProperty('voices')\n"
    "if v: e.setProperty('voice', v[0].id)\n"
    "e.say(sys.argv[1])\n"
    "e.runAndWait()\n"
)


class Speaker:
    """Speaks text with pyttsx3 in a child process; stop() ends it immediately."""

    def __init__(self):
        self.proc = None

    def say(self, text):
        self.stop()
        try:
            self.proc = subprocess.Popen([sys.executable, "-c", _TTS_SCRIPT, text])
        except Exception as e:
            print(f"Audio error: {e}")
            self.proc = None

    def stop(self):
        if self.proc is not None and self.proc.poll() is None:
            try:
                self.proc.terminate()
            except Exception as e:
                print(f"Audio stop error: {e}")
        self.proc = None

    def is_speaking(self):
        return self.proc is not None and self.proc.poll() is None


def _tts_command(text):
    return [sys.executable, "-c", _TTS_SCRIPT, text]


class SharedSpeaker:
    """One speaker for the whole station.

    Announcements from different cameras play one after another instead of over each other.
    Each camera (the "owner") has at most one announcement waiting, and can stop its own
    speech without cutting off another camera's announcement.
    """

    def __init__(self, command_factory=None):
        self._lock = threading.Lock()
        self._queue = []                 # [(owner, text)]
        self._current = None             # (owner, process)
        self._command = command_factory or _tts_command

    def _playing(self):
        return self._current is not None and self._current[1].poll() is None

    def _start_next(self):               # call with the lock held
        if self._playing():
            return
        self._current = None
        if self._queue:
            owner, text = self._queue.pop(0)
            try:
                self._current = (owner, subprocess.Popen(self._command(text)))
            except Exception as e:
                print(f"Audio error: {e}")

    def _stop_current(self, owner):      # call with the lock held
        if self._playing() and self._current[0] == owner:
            try:
                self._current[1].terminate()
            except Exception as e:
                print(f"Audio stop error: {e}")
            self._current = None

    def say(self, owner, text):
        with self._lock:
            self._stop_current(owner)
            self._queue = [q for q in self._queue if q[0] != owner]
            self._queue.append((owner, text))
            self._start_next()

    def stop(self, owner):
        with self._lock:
            self._queue = [q for q in self._queue if q[0] != owner]
            self._stop_current(owner)
            self._start_next()

    def is_speaking(self, owner):
        with self._lock:
            self._start_next()           # also moves the queue along when the last speech has ended
            playing = self._playing() and self._current[0] == owner
            waiting = any(q[0] == owner for q in self._queue)
            return playing or waiting


class CameraSpeaker:
    """Gives one camera the same say / stop / is_speaking interface as a plain Speaker."""

    def __init__(self, shared, owner):
        self.shared, self.owner = shared, owner

    def say(self, text):
        self.shared.say(self.owner, text)

    def stop(self):
        self.shared.stop(self.owner)

    def is_speaking(self):
        return self.shared.is_speaking(self.owner)


class AnnouncementController:
    def __init__(self, cooldown=COOLDOWN_SECONDS, auto=AUTO_ANNOUNCE,
                 max_announcements=MAX_ANNOUNCEMENTS_PER_APPROACH):
        self.train_state = "none"
        self.state = "idle"            # idle | prompt | cooldown (only used while approaching)
        self.level = None
        self.cooldown_until = 0.0
        self.spoken_level = None
        self.announcements_made = 0
        self.cooldown = cooldown
        self.auto = auto
        self.max_announcements = max_announcements

    # ---- helpers
    def _reset(self):
        self.state, self.level, self.spoken_level = "idle", None, None

    def _announce(self, level, now):
        self.state = "cooldown"
        self.level = level
        self.cooldown_until = now + self.cooldown
        self.spoken_level = level
        self.announcements_made += 1
        return [("speak", MESSAGES[self.train_state][level])]

    def _may_prompt(self):
        return self.announcements_made < self.max_announcements

    # ---- train state
    def set_train_state(self, new_state, speaking=False):
        """Operator (later: the train schedule) tells us what the platform is doing."""
        if new_state not in TRAIN_STATES:
            return []
        actions = [("stop",)] if speaking else []
        self.train_state = new_state
        self.announcements_made = 0          # a new situation: start counting afresh
        self._reset()
        return actions

    # ---- per-frame update
    def on_level(self, level, now, speaking=False):
        """Call once per processed frame. Returns actions: ('speak', text) or ('stop',)."""
        actions = []

        if level == "low":
            if speaking:
                actions.append(("stop",))
            self._reset()
            return actions

        if self.spoken_level and LEVEL_RANK[level] < LEVEL_RANK[self.spoken_level]:
            if speaking:
                actions.append(("stop",))
            self.spoken_level = None

        if self.state == "idle":
            if self._may_prompt():
                self.state, self.level = "prompt", level
        elif self.state == "prompt":
            self.level = level
        elif self.state == "cooldown":
            escalated = LEVEL_RANK[level] > LEVEL_RANK[self.level]
            expired = now >= self.cooldown_until and not speaking
            if (escalated or expired) and self._may_prompt():
                self.state, self.level = "prompt", level

        if self.state == "prompt" and self.auto:
            actions += self._announce(self.level, now)
        return actions

    def on_command(self, cmd, now):
        """Operator pressed Confirm ('announce') or Skip ('skip')."""
        if self.state != "prompt":
            return []
        if cmd == "announce":
            return self._announce(self.level, now)
        if cmd == "skip":
            self.state = "cooldown"
            self.cooldown_until = now + self.cooldown
        return []

    # ---- text for the screen
    def prompt_text(self):
        """Announcement text to confirm, or None when there is no active prompt."""
        if self.state == "prompt" and self.level in MESSAGES[self.train_state]:
            return MESSAGES[self.train_state][self.level]
        return None

    def staff_alert_text(self, level):
        """On-screen staff alert (no sound) when crowding happens with no train nearby."""
        if self.train_state == "none" and level in STAFF_ALERTS:
            return STAFF_ALERTS[level]
        return None