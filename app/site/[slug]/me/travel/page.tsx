import React from 'react';
import MyTrips from '@/components/site/travel/MyTrips';
import TravelPage from '@/components/site/travel/Page';

export default async function MyTravelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <TravelPage narrow title="My trips">
      <MyTrips slug={slug} />
    </TravelPage>
  );
}
