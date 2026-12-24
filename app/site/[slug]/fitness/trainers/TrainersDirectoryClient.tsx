"use client";

import React from "react";
import type { PublicTrainer } from "@/lib/fitness/publicFitness";
import GymPage from "@/components/site/fitness/Page";
import TrainerCards from "@/components/site/fitness/TrainerCards";
import { MUTED } from "@/components/site/fitness/ui";

export default function TrainersDirectoryClient(props: { slug: string; trainers: PublicTrainer[]; branches: Array<{ id: string; name: string }> }) {
  return (
    <GymPage id="trainers" title="Trainers" intro="Ask for a personal session at a time that suits you. We confirm it with you.">
      {props.trainers.length ? <TrainerCards {...props} /> : <p className={`text-lg ${MUTED}`}>No trainers are listed yet.</p>}
    </GymPage>
  );
}
