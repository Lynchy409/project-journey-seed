// My Journey MT5 history bridge. Read-only: never sends trading orders.
// Compile in MetaEditor; attach to ONE chart; allow receiver origin in WebRequest.
#property strict
#property version "1.00"
input string ReceiverUrl="https://project--6d469f57-3892-4762-97e3-f34c0fbad602.lovable.app/api/public/mt5";
input string SyncToken="";
input long ExpectedLogin=0;
input string ExpectedServer="";
input datetime SyncFrom=D'2026.12.12 00:00'; // Choose your own first import date, broker time.
input int PollSeconds=30;
ulong acknowledged[];
string ackFile;

string Quote(string s) {
  StringReplace(s,"\\","\\\\"); StringReplace(s,"\"","\\\"");
  StringReplace(s,"\r","\\r"); StringReplace(s,"\n","\\n"); StringReplace(s,"\t","\\t");
  return "\""+s+"\"";
}
string Stamp(datetime t) { string s=TimeToString(t,TIME_DATE|TIME_SECONDS);StringReplace(s,".","-");StringReplace(s," ","T");return s; }
string Num(double n) { return DoubleToString(n,10); }
bool Contains(ulong &items[],ulong id) { for(int i=0;i<ArraySize(items);i++)if(items[i]==id)return true;return false; }
void Append(ulong &items[],ulong id) { int n=ArraySize(items);ArrayResize(items,n+1);items[n]=id; }
bool PositionOpen(ulong id) {
  for(int i=0;i<PositionsTotal();i++) {
    if(PositionGetTicket(i)>0 && (ulong)PositionGetInteger(POSITION_IDENTIFIER)==id)return true;
  }
  return false;
}
void SaveAck(ulong id) {
  int f=FileOpen(ackFile,FILE_READ|FILE_WRITE|FILE_TXT|FILE_ANSI);
  if(f==INVALID_HANDLE) { Print("My Journey: cannot save acknowledgement file; safe duplicate retries may occur.");return; }
  FileSeek(f,0,SEEK_END);FileWrite(f,(string)id);FileClose(f);Append(acknowledged,id);
}
string DealJson(ulong ticket) {
  long entry=HistoryDealGetInteger(ticket,DEAL_ENTRY);
  string kind=entry==DEAL_ENTRY_IN?"in":entry==DEAL_ENTRY_OUT?"out":entry==DEAL_ENTRY_OUT_BY?"out_by":"inout";
  string side=HistoryDealGetInteger(ticket,DEAL_TYPE)==DEAL_TYPE_BUY?"buy":"sell";
  return "{\"ticket\":"+Quote((string)ticket)+",\"entry\":"+Quote(kind)+",\"direction\":"+Quote(side)
    +",\"volume\":"+Num(HistoryDealGetDouble(ticket,DEAL_VOLUME))+",\"price\":"+Num(HistoryDealGetDouble(ticket,DEAL_PRICE))
    +",\"time\":"+Quote(Stamp((datetime)HistoryDealGetInteger(ticket,DEAL_TIME)))
    +",\"profit\":"+Num(HistoryDealGetDouble(ticket,DEAL_PROFIT))+",\"commission\":"+Num(HistoryDealGetDouble(ticket,DEAL_COMMISSION))
    +",\"swap\":"+Num(HistoryDealGetDouble(ticket,DEAL_SWAP))+",\"fee\":"+Num(HistoryDealGetDouble(ticket,DEAL_FEE))
    +",\"stop\":"+Num(HistoryDealGetDouble(ticket,DEAL_SL))+",\"target\":"+Num(HistoryDealGetDouble(ticket,DEAL_TP))+"}";
}
bool SendPosition(ulong id) {
  if(PositionOpen(id) || !HistorySelectByPosition(id))return true;
  string jsonDeals="",symbol="";double volumeIn=0,volumeOut=0;
  for(int j=0;j<HistoryDealsTotal();j++) {
    ulong ticket=HistoryDealGetTicket(j);if(ticket==0)continue;
    long type=HistoryDealGetInteger(ticket,DEAL_TYPE);
    if(type!=DEAL_TYPE_BUY && type!=DEAL_TYPE_SELL)continue;
    long entry=HistoryDealGetInteger(ticket,DEAL_ENTRY);
    if(entry==DEAL_ENTRY_INOUT) { Print("My Journey: reversed position ",(string)id," requires manual logging; skipped.");return true; }
    if(entry==DEAL_ENTRY_IN)volumeIn+=HistoryDealGetDouble(ticket,DEAL_VOLUME);
    else volumeOut+=HistoryDealGetDouble(ticket,DEAL_VOLUME);
    if(jsonDeals!="")jsonDeals+=",";jsonDeals+=DealJson(ticket);symbol=HistoryDealGetString(ticket,DEAL_SYMBOL);
  }
  if(volumeIn<=0 || MathAbs(volumeIn-volumeOut)>0.0000001)return true;
  string body="{\"accountLogin\":"+Quote((string)AccountInfoInteger(ACCOUNT_LOGIN))+",\"brokerServer\":"+Quote(AccountInfoString(ACCOUNT_SERVER))
    +",\"currency\":"+Quote(AccountInfoString(ACCOUNT_CURRENCY))+",\"positionId\":"+Quote((string)id)+",\"symbol\":"+Quote(symbol)+",\"deals\":["+jsonDeals+"]}";
  char payload[],response[];StringToCharArray(body,payload,0,WHOLE_ARRAY,CP_UTF8);ArrayResize(payload,ArraySize(payload)-1);
  string headers="Content-Type: application/json\r\nAuthorization: Bearer "+SyncToken+"\r\n",responseHeaders;
  ResetLastError();int code=WebRequest("POST",ReceiverUrl,headers,10000,payload,response,responseHeaders);
  if(code==200) { SaveAck(id);Print("My Journey: synced closed position ",(string)id);return true; }
  // Never log token, request headers or full account history.
  if(code==-1)Print("My Journey: WebRequest failed. Check internet and allowed URL. Error ",GetLastError());
  else Print("My Journey: sync returned HTTP ",code," for position ",(string)id,". Check connection setup; will retry.");
  return false;
}
int OnInit() {
  if(StringLen(SyncToken)!=64 || ExpectedLogin<=0 || ExpectedServer=="" || StringFind(ReceiverUrl,"https://")!=0) {
    Print("My Journey: configure HTTPS receiver, SyncToken, ExpectedLogin and ExpectedServer.");return INIT_PARAMETERS_INCORRECT;
  }
  if(AccountInfoInteger(ACCOUNT_LOGIN)!=ExpectedLogin || AccountInfoString(ACCOUNT_SERVER)!=ExpectedServer) {
    Print("My Journey: wrong MT5 account/server. Nothing sent.");return INIT_PARAMETERS_INCORRECT;
  }
  string safe=ExpectedServer;StringReplace(safe,"/","_");StringReplace(safe,"\\","_");StringReplace(safe,":","_");
  ackFile="MyJourney_"+(string)ExpectedLogin+"_"+safe+".txt";
  int f=FileOpen(ackFile,FILE_READ|FILE_TXT|FILE_ANSI);
  if(f!=INVALID_HANDLE) { while(!FileIsEnding(f)) { string line=FileReadString(f);ulong id=(ulong)StringToInteger(line);if(id>0)Append(acknowledged,id); }FileClose(f); }
  EventSetTimer(MathMax(10,PollSeconds));Print("My Journey: bridge ready; times are broker server times. No trading orders are sent.");return INIT_SUCCEEDED;
}
void OnDeinit(const int reason) { EventKillTimer(); }
void OnTimer() {
  if(!TerminalInfoInteger(TERMINAL_CONNECTED))return;
  if(AccountInfoInteger(ACCOUNT_LOGIN)!=ExpectedLogin || AccountInfoString(ACCOUNT_SERVER)!=ExpectedServer) {Print("My Journey: account changed; sync paused.");return;}
  if(!HistorySelect(SyncFrom,TimeCurrent()))return;
  // Copy candidate IDs before HistorySelectByPosition replaces the selected history.
  ulong candidates[];
  for(int i=0;i<HistoryDealsTotal();i++) {
    ulong ticket=HistoryDealGetTicket(i);if(ticket==0)continue;
    long entry=HistoryDealGetInteger(ticket,DEAL_ENTRY);
    if(entry!=DEAL_ENTRY_OUT && entry!=DEAL_ENTRY_OUT_BY && entry!=DEAL_ENTRY_INOUT)continue;
    ulong id=(ulong)HistoryDealGetInteger(ticket,DEAL_POSITION_ID);
    if(id>0 && !Contains(acknowledged,id) && !Contains(candidates,id))Append(candidates,id);
  }
  int count=0;
  for(int j=0;j<ArraySize(candidates) && count<20;j++) { if(PositionOpen(candidates[j]))continue;if(!SendPosition(candidates[j]))break;count++; }
}
