import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/LanguageContext";
import { announceAlert } from "@/lib/speech";

const LABEL = { en: "Play alert sound and voice", te: "హెచ్చరిక శబ్దం మరియు వాయిస్ ప్లే చేయండి", hi: "अलर्ट की आवाज़ और संदेश चलाएँ", ta: "எச்சரிக்கை ஒலி இயக்கு" };

export default function AlertCueButton() {
  const { language } = useLanguage();
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => announceAlert(language)}>
      <BellRing className="mr-1.5 h-4 w-4" aria-hidden="true" /> {LABEL[language] ?? LABEL.en}
    </Button>
  );
}
