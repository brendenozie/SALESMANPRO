import DealershipForm from "@/components/site/automotive/forms";
import { CARD, PAGE, WIDTH } from "@/components/site/automotive/ui";

export default function TradeInPage() {
  return (
    <div className={PAGE}>
      <div className={`${WIDTH} max-w-3xl py-10`}>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Trade in your vehicle</h1>
        <div className={`${CARD} mt-8 p-5 sm:p-8`}><DealershipForm kind="TRADE_IN" /></div>
      </div>
    </div>
  );
}
