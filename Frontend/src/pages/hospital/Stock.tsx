import { useState } from 'react';
import { HandHeart } from 'lucide-react';
import { Button, LargeTitle, Page, Sheet } from '@/ui';
import { StockView } from '../shared/StockView';
import { SurplusForm } from '../shared/SurplusForm';
import { useSiteMe } from '../shared/useSiteMe';

export function HospitalStock() {
  const me = useSiteMe();
  const [sheet, setSheet] = useState(false);
  return (
    <Page title="Stock">
      <LargeTitle
        title="Stock"
        subtitle={me.siteName ?? undefined}
        actions={
          <Button variant="tinted" tone="accent" icon={<HandHeart size={17} />} onClick={() => setSheet(true)} aria-label="Declare surplus">
            <span className="hidden sm:inline">Declare surplus</span>
            <span className="sm:hidden">Surplus</span>
          </Button>
        }
      />
      <StockView siteId={me.id} />
      <Sheet grouped open={sheet} onClose={() => setSheet(false)} title="Declare surplus" description="Offer what you won’t use, so another site can take it.">
        <SurplusForm siteId={me.id} siteName={me.siteName} defaultType="BLOOD" onDone={() => setSheet(false)} />
      </Sheet>
    </Page>
  );
}
