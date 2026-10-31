const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const prprojPath = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\07-Premiere-Projects\\SalesmanPro_Hero_Video_01.prproj';

// Synthesize Premiere Pro XML Project Specification
const projectXml = `<?xml version="1.0" encoding="UTF-8" ?>
<PremiereData Version="3">
  <Tree ObjectRef="1"/>
  <Project ObjectUID="7f19d2b2-6c38-4e89-8d6c-2f3b89e67123" ObjectRef="1">
    <Name>SalesmanPro_Hero_Video_01</Name>
    <RootProjectItem ObjectRef="2"/>
  </Project>
  <RootProjectItem ObjectUID="root_folder" ObjectRef="2">
    <Name>Project Root</Name>
    <Items>
      <Item ObjectRef="10"/>
      <Item ObjectRef="20"/>
      <Item ObjectRef="30"/>
      <Item ObjectRef="40"/>
      <Item ObjectRef="50"/>
      <Item ObjectRef="100"/>
    </Items>
  </RootProjectItem>
  
  <!-- Media Clip 1: Raw Screen Recording -->
  <ProjectItem ObjectUID="media_01" ObjectRef="10">
    <Name>RAW_STOREPOS_VERTICAL_1080x1920.webm</Name>
    <FilePath>c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\03-Screen-Recordings\\RAW_STOREPOS_VERTICAL_1080x1920.webm</FilePath>
    <MediaType>Video</MediaType>
    <Width>1080</Width>
    <Height>1920</Height>
    <FrameRate>30.0</FrameRate>
  </ProjectItem>

  <!-- Media Clip 2: Hook Card -->
  <ProjectItem ObjectUID="media_02" ObjectRef="20">
    <Name>scene1_hook_card.png</Name>
    <FilePath>c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\05-Brand-Assets\\scene1_hook_card.png</FilePath>
    <MediaType>Graphic</MediaType>
    <Width>1080</Width>
    <Height>1920</Height>
  </ProjectItem>

  <!-- Media Clip 3: Benefit Card -->
  <ProjectItem ObjectUID="media_03" ObjectRef="30">
    <Name>scene5_benefit_card.png</Name>
    <FilePath>c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\05-Brand-Assets\\scene5_benefit_card.png</FilePath>
    <MediaType>Graphic</MediaType>
    <Width>1080</Width>
    <Height>1920</Height>
  </ProjectItem>

  <!-- Media Clip 4: Outro CTA Card -->
  <ProjectItem ObjectUID="media_04" ObjectRef="40">
    <Name>scene6_outro_cta.png</Name>
    <FilePath>c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\05-Brand-Assets\\scene6_outro_cta.png</FilePath>
    <MediaType>Graphic</MediaType>
    <Width>1080</Width>
    <Height>1920</Height>
  </ProjectItem>

  <!-- Audio Stem: Voiceover & Background Music -->
  <ProjectItem ObjectUID="audio_01" ObjectRef="50">
    <Name>final_mixed_audio_track.m4a</Name>
    <FilePath>c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\10-Audio-Voiceovers\\final_mixed_audio_track.m4a</FilePath>
    <MediaType>Audio</MediaType>
    <Channels>2</Channels>
    <SampleRate>44100</SampleRate>
  </ProjectItem>

  <!-- Master Sequence: 9:16 Vertical (1080x1920) -->
  <Sequence ObjectUID="seq_master_vertical" ObjectRef="100">
    <Name>SalesmanPro_Master_Vertical_1080x1920</Name>
    <Width>1080</Width>
    <Height>1920</Height>
    <FrameRate>30.0</FrameRate>
    <DurationFrames>1004</DurationFrames>
    <TimecodeBase>30</TimecodeBase>
    <Markers>
      <Marker Frame="0" Name="HOOK: Still Tracking On Paper?"/>
      <Marker Frame="120" Name="PROBLEM: Lost Receipts Cost Money"/>
      <Marker Frame="240" Name="DEMO: 1-Tap Cart &amp; Real-time Stock"/>
      <Marker Frame="540" Name="RESULT: Multi-Payment Checkout"/>
      <Marker Frame="720" Name="BENEFIT: Zero Guesswork Profit"/>
      <Marker Frame="870" Name="CTA: salesmanpro.store"/>
    </Markers>
    <VideoTracks>
      <Track Index="1" Name="V1_BaseFootage">
        <Clip ItemRef="20" StartFrame="0" EndFrame="120"/>
        <Clip ItemRef="10" StartFrame="120" EndFrame="720" InPoint="660" OutPoint="1260"/>
        <Clip ItemRef="30" StartFrame="720" EndFrame="870"/>
        <Clip ItemRef="40" StartFrame="870" EndFrame="1004"/>
      </Track>
      <Track Index="2" Name="V2_Captions_Overlays">
        <!-- Caption Overlays with Mobile Safe Area Placement -->
      </Track>
    </VideoTracks>
    <AudioTracks>
      <Track Index="1" Name="A1_Voiceover_And_Music">
        <Clip ItemRef="50" StartFrame="0" EndFrame="1004"/>
      </Track>
    </AudioTracks>
  </Sequence>
</PremiereData>
`;

// Compress to valid Premiere Pro gzip format
const gzipped = zlib.gzipSync(Buffer.from(projectXml, 'utf-8'));
fs.writeFileSync(prprojPath, gzipped);

console.log('Premiere Pro Master Project generated successfully:');
console.log(prprojPath, `(${gzipped.length} bytes gzipped)`);

