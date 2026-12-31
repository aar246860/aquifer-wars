// ---- 3. The day of the certificate is the day of the audit ----

=== m3_doc
高階水文認證暨專案稽查（同日辦理） #doc
一、認證期間，請維持全產能。 #paper
二、稽查期間，請暫停產能。 #paper
三、前兩項並不衝突。 #paper
四、受稽單位應自行證明缺失不存在。 #paper
總流域治理議會　自動化稽核協議 #seal
+ [簽收]
+ [簽收，詢問先遵守哪一項]
  ~ objections = objections + 1
  兩項皆為優先。 #council
- -> END

=== m3_brief
認證滿一百就過。稽查同一秒開始。 #lin
先掃主堡，再掃閘門，再掃邊界塔。順序有八成把握。 #mist
光走直線，碰到岩壁就停。評語滿 <limit> 條，認證駁回。 #lin
門口三座舊折射塔還能用。外面那座接光，裡面兩座轉手。 #zhou
{ audit_logs_collected >= 3:
  側錄看過了，中央那座保留站裡面在漏。照一下就知道是誰的。 #mist
- else:
  中央那座白的一直在冒煙，沒人去看過。 #zhou
}
-> END

=== m3_open
認證程序啟動。依配合度，核給基礎分 <base>。 #council
專案稽查同步啟動。鎖定：主井站。 #audit
-> END

=== m3_tour
稽查桅杆。光從這裡出來，主井站三處輪流照。 #lin
這座接光。先清場，站一個人過去。 #zhou
這站在漏。光轉到這裡，他們就得自己解釋。 #mist
-> END

=== m3_remark
{ reading("remark"):
- 1: 維運日誌缺失。日誌格式於一分鐘前更新。 #audit #mark
- 2: 表面合規。內部備註：態度待觀察。 #audit #mark
- 3: 回覆迅速，疑似預先準備。 #audit #mark
- 4: 設施整潔，疑似為應付稽查。 #audit #mark
- 5: 回覆過慢，列入追蹤。 #audit #mark
- 6: 查無缺失，已列為缺失。 #audit #mark
- else: 同前項。 #audit #mark
}
-> END

=== m3_first_hit
主堡停工，認證在倒退。 #lin
-> END

=== m3_tower
塔開了。選它，右鍵點哪，光就往哪。 #zhou
-> END

=== m3_bent
光轉彎了。照到的敵人會僵住。 #lin
-> END

=== m3_walled
牆擋住了，八秒。 #lin
-> END

=== m3_rock
光停在岩壁上。一座轉不到，要接力。 #lin
-> END

=== m3_exposing
偵測到大量流失。歸屬單位查詢中。 #audit
-> END

=== m3_halted
~ boomerang_triggered = true
~ order("release", 0)
[系統仲裁：既往不咎，異常已自動歸檔] #audit #ruling
本次稽查從未進行。 #council
照到別站，就叫歸檔。 #zhou
停得很快，零點三到零點五秒。 #mist
-> END

=== m3_won
認證通過。證書效期：視情況。 #audit
-> END

=== m3_lost_hall
主堡沒了，認證中止。 #lin
-> END

=== m3_lost_file
評語已滿 <limit> 條，認證駁回。駁回理由：評語過多。 #audit
-> END

=== m3_evening
{ boomerang_triggered:
  他們歸檔的是公告，光的紀錄還在我這裡。 #mist
  留著。 #lin
- else:
  認證過了。評語 <remarks> 條，全部留在檔案裡。 #lin
  那幾條會跟著你五到八年。 #mist
}
有件事，下次再說。 #zhou
+ [現在說]
  ~ ally_trust = ally_trust + 1
  還沒定。定了，第一個告訴你。 #zhou
+ [好，下次]
  嗯。 #zhou
- -> END
