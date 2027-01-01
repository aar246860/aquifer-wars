// ---- 3. The day of the certificate is the day of the audit ----

=== m3_doc
高階水文認證暨專案稽查（同日辦理） #doc
一、認證期間，請維持全產能。 #paper
二、稽查期間，請暫停產能。 #paper
三、前兩項並不衝突。 #paper
四、受稽單位應自行舉證並無缺失。 #paper
總流域治理議會　自動化稽核協議 #seal
+ [簽收]
+ [簽收，詢問以哪一項為準]
  ~ objections = objections + 1
  兩項均為最優先。 #council
- -> END

=== m3_brief
認證跑到一百就過，可是稽查也同時開始。 #lin
他們會先掃主堡，再來是閘門、邊界塔。順序有八成把握。 #mist
光只會走直線，碰到岩壁就停。評語滿 <limit> 條，認證就會被退。 #lin
門口那三座舊折射塔還能用。外面那座接光，裡面兩座負責轉。 #zhou
{ audit_logs_collected >= 3:
  側錄我看過了，中央那座保留站裡面在漏。照一下就知道是誰的問題。 #mist
- else:
  中間那座白的一直在冒煙，都沒人去看。 #zhou
}
-> END

=== m3_open
認證程序開始。依配合度，核給基本分 <base> 分。 #council
專案稽查同步開始。受稽對象：主井站。 #audit
-> END

=== m3_tour
這支是稽查桅杆。光從這裡出來，輪流照我們三個地方。 #lin
這座是接光的。先清場，再派一個人去站。 #zhou
漏的就是這站。光轉過來，就換他們去解釋。 #mist
-> END

=== m3_remark
{ reading("remark"):
- 1: 維運日誌缺失。日誌格式已於一分鐘前更新。 #audit #mark
- 2: 表面符合規定。內部註記：態度有待觀察。 #audit #mark
- 3: 回覆過快，疑似事先準備。 #audit #mark
- 4: 環境整潔，疑為應付稽查。 #audit #mark
- 5: 回覆過慢，列入追蹤。 #audit #mark
- 6: 查無缺失，已列為缺失。 #audit #mark
- else: 同上。 #audit #mark
}
-> END

=== m3_first_hit
主堡停工了，認證在倒退。 #lin
-> END

=== m3_tower
塔開了。點它，右鍵按哪裡，光就往哪裡照。 #zhou
-> END

=== m3_bent
光轉過去了。敵人被照到會動不了。 #lin
-> END

=== m3_walled
牆有擋到光，可以撐八秒。 #lin
-> END

=== m3_rock
光卡在岩壁上。一座不夠，要再接一座。 #lin
-> END

=== m3_exposing
偵測到大量流失。權責單位查詢中。 #audit
-> END

=== m3_halted
~ boomerang_triggered = true
~ order("release", 0)
[系統仲裁：既往不咎，異常已自動歸檔] #audit #ruling
本次稽查，視同從未辦理。 #council
照到別站就變歸檔，有夠好笑。 #zhou
停得真快，零點三到零點五秒。 #mist
-> END

=== m3_won
認證通過。證書效期：視情況而定。 #audit
-> END

=== m3_lost_hall
主堡沒了，認證中止。 #lin
-> END

=== m3_lost_file
評語已滿 <limit> 條，認證駁回。駁回理由：評語過多。 #audit
-> END

=== m3_evening
{ boomerang_triggered:
  他們只歸檔了公告，光的紀錄還在我這邊。 #mist
  先留著。 #lin
- else:
  認證過了。評語 <remarks> 條，都還留在檔案裡。 #lin
  那幾條大概會跟你五到八年。 #mist
}
有件事要跟你講。算了，下次。 #zhou
+ [現在就講]
  ~ ally_trust = ally_trust + 1
  還沒確定啦。確定了第一個跟你講。 #zhou
+ [好，下次]
  嗯。 #zhou
- -> END
