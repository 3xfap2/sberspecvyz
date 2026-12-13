// Keep the speech engine and its WebAssembly permission outside the game page.
importScripts('./vosk-0.0.8.js');
const model = Vosk.createModel(new URL('./ru-0.22.tar.gz',self.location.href).href,-1);
model.catch(()=>self.postMessage({error:'local-model'}));
self.onmessage = async ({data})=>{
  try {
    const engine=await model;
    const recognizer=new engine.KaldiRecognizer(16000);
    const words=[];
    let final=false;
    const receive=message=>{
      const text=message.result.text;
      if(text)words.push(text);
      if(!final){
        final=true;
        recognizer.retrieveFinalResult();
        return;
      }
      recognizer.remove();
      self.postMessage({text:words.join(' ')});
    };
    recognizer.on('error',()=>self.postMessage({error:'local-model'}));
    recognizer.on('result',receive);
    recognizer.on('partialresult',receive);
    recognizer.acceptWaveformFloat(data,16000);
  } catch {
    self.postMessage({error:'local-model'});
  }
};
