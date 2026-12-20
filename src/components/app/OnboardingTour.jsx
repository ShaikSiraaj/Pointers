import { useEffect, useState } from "react";
import { HelpCircle, Volume2, BellRing } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/LanguageContext";
import { announceAlert, speak } from "@/lib/speech";

const SEEN_KEY = "pointers:tour-seen";

const COPY = {
  en: {
    next: "Next", back: "Back", done: "Done", listen: "Listen", test: "Test alert sound", help: "Replay tour",
    steps: [
      ["1. Collect feedback", "Customers send feedback through a QR code, a web form or a CSV upload."],
      ["2. AI sorts it", "Every item gets a category, severity, store, language and sentiment."],
      ["3. Assign an owner", "Give each issue an owner and a due date. Overdue actions turn red."],
      ["4. Watch for alerts", "Emerging issues show with an icon, colour, a buzzer and a voice message."],
      ["5. Change language", "Use the language button to switch between English, Telugu and Hindi. Replay this tour any time."],
    ],
  },
  te: {
    next: "తదుపరి", back: "వెనుకకు", done: "పూర్తయింది", listen: "వినండి", test: "హెచ్చరిక శబ్దం పరీక్షించండి", help: "టూర్ మళ్లీ చూడండి",
    steps: [
      ["1. అభిప్రాయాన్ని సేకరించండి", "కస్టమర్లు QR కోడ్, వెబ్ ఫారం లేదా CSV అప్‌లోడ్ ద్వారా అభిప్రాయం పంపుతారు."],
      ["2. AI వర్గీకరిస్తుంది", "ప్రతి అభిప్రాయానికి వర్గం, తీవ్రత, స్టోర్, భాష, భావం చూపబడతాయి."],
      ["3. యజమానిని కేటాయించండి", "ప్రతి సమస్యకు బాధ్యుడిని, గడువు తేదీని ఇవ్వండి. గడువు దాటితే ఎరుపు రంగులో కనిపిస్తుంది."],
      ["4. హెచ్చరికలను చూడండి", "కొత్త సమస్యలు చిహ్నం, రంగు, బజర్ మరియు వాయిస్ సందేశంతో చూపబడతాయి."],
      ["5. భాష మార్చండి", "భాష బటన్‌తో ఇంగ్లీష్, తెలుగు, హిందీ మధ్య మారండి. ఈ టూర్‌ను ఎప్పుడైనా మళ్లీ చూడవచ్చు."],
    ],
  },
  hi: {
    next: "आगे", back: "पीछे", done: "पूरा हुआ", listen: "सुनें", test: "अलर्ट की आवाज़ जाँचें", help: "टूर दोबारा देखें",
    steps: [
      ["1. फीडबैक इकट्ठा करें", "ग्राहक QR कोड, वेब फ़ॉर्म या CSV अपलोड से फीडबैक भेजते हैं।"],
      ["2. AI छाँटता है", "हर फीडबैक को श्रेणी, गंभीरता, स्टोर, भाषा और भावना मिलती है।"],
      ["3. ज़िम्मेदार तय करें", "हर समस्या के लिए ज़िम्मेदार व्यक्ति और अंतिम तारीख़ दें। देर होने पर वह लाल हो जाती है।"],
      ["4. अलर्ट देखें", "नई समस्याएँ आइकन, रंग, बज़र और आवाज़ संदेश के साथ दिखती हैं।"],
      ["5. भाषा बदलें", "भाषा बटन से अंग्रेज़ी, तेलुगु और हिंदी चुनें। यह टूर कभी भी दोबारा देख सकते हैं।"],
    ],
  },
};

export default function OnboardingTour() {
  const { language } = useLanguage();
  const copy = COPY[language] ?? COPY.en;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (!localStorage.getItem(SEEN_KEY)) setOpen(true);
    } catch { /* storage unavailable */ }
  }, []);

  const close = () => {
    setOpen(false);
    setStep(0);
    try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* ignore */ }
  };
  const [title, body] = copy.steps[step];
  const last = step === copy.steps.length - 1;

  return (
    <>
      <button
        type="button"
        onClick={() => { setStep(0); setOpen(true); }}
        className="fixed bottom-4 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={copy.help}
        title={copy.help}
      >
        <HelpCircle className="h-6 w-6" />
      </button>
      <Dialog open={open} onOpenChange={(value) => (value ? setOpen(true) : close())}>
        <DialogContent className="max-w-[92vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{body}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => speak(`${title}. ${body}`, language)}>
              <Volume2 className="mr-1.5 h-4 w-4" aria-hidden="true" /> {copy.listen}
            </Button>
            {step === 3 && (
              <Button type="button" variant="outline" size="sm" onClick={() => announceAlert(language)}>
                <BellRing className="mr-1.5 h-4 w-4" aria-hidden="true" /> {copy.test}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">{step + 1} / {copy.steps.length}</p>
          <DialogFooter className="gap-2">
            {step > 0 && <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>{copy.back}</Button>}
            <Button type="button" onClick={() => (last ? close() : setStep(step + 1))}>{last ? copy.done : copy.next}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
