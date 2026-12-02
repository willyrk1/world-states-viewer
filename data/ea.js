// ea: [id, name, start, end, opts]. See data/regions.js for the format.
DATA.ea=[
['qing','Qing China','1616-02-17','1912-02-12',{note:'Nurhaci founded the Later Jin; Hong Taiji renamed it Qing in 1636, and it took Beijing in 1644.',f:['ming'],n:[['1616-02-17','Later Jin'],['1636-05-15','Qing China']],aka:'Later Jin, Manchu, Qing dynasty, Chinese Empire, Manchu',q:'Q8733'}],
['ming','Ming China',null,'1644-04-25',{t:['qing'],q:'Q9903',aka:'Ming dynasty, China, Southern Ming',note:'Beijing fell to Li Zicheng’s rebels and then to the Qing; Ming loyalists held out in the south as the Southern Ming until 1662.'}],
['tungning','Kingdom of Tungning','1662-02-01','1683-09-05',{f:['batavian'],t:['qing'],q:'Q152855',aka:'Taiwan, Koxinga, Zheng, Dongning',note:'Koxinga’s Ming loyalist state on Taiwan, founded when he drove the Dutch out of their colony there; surrendered to the Qing.'}],
['northernyuan','Northern Yuan',null,'1635',{t:['qing'],q:'Q8959',aka:'Mongols, Chahar, Ligdan Khan',note:'The Mongol khanate north of the Great Wall; Ligdan Khan’s son surrendered to the Later Jin.'}],
['yarkent','Yarkent Khanate',null,'1705',{t:['dzungar'],q:'Q1188459',n:[[null,'Moghulistan'],['1514','Yarkent Khanate']],aka:'Moghulistan, Kashgar, Yarkand, Chagatai',note:'Chagatai Mongol khanate of the Tarim Basin; under Dzungar control from 1680 and absorbed by 1705.'}],
['tibet0','Tibet',null,'1720',{t:['qing'],n:[[null,'Tibet'],['1642-04-13','Tibet (Ganden Phodrang)']],aka:'Ganden Phodrang, Dalai Lama, Lhasa, Tsangpa',note:'Divided among rival princes until Güshi Khan made the Fifth Dalai Lama its ruler in 1642; under Qing protection from 1720.'}],
['taiping','Taiping Heavenly Kingdom','1851-01-11','1864-07-19',{f:['qing'],t:['qing'],lim:1,q:'Q3486676',aka:'Taiping Rebellion, Hong Xiuquan'}],
['formosa','Republic of Formosa','1895-05-25','1895-10-21',{f:['qing'],t:['japan'],lim:1,q:'Q319881',aka:'Taiwan Republic',note:'Proclaimed on Taiwan to resist its cession to Japan.'}],
['roc','Republic of China','1912-01-01',null,{f:['qing'],n:[['1912-01-01','Republic of China'],['1949-12-07','Taiwan (Republic of China)']],aka:'Taiwan, ROC, Kuomintang',note:'Government moved to Taiwan in 1949; lost the UN seat in 1971 and is now recognized by about a dozen states.',q:'Q865'}],
['prc','China',"1949-10-01",null,{f:['roc'],aka:"People's Republic of China, PRC",q:'Q148'}],
['mongolia','Mongolia','1911-12-29',null,{f:['qing'],n:[['1911-12-29','Bogd Khanate of Mongolia'],['1924-11-26',"Mongolian People's Republic"],['1992-02-13','Mongolia']],aka:'Outer Mongolia',q:'Q711'}],
['tibet','Tibet','1913-02-13','1951-05-23',{r:'tibet0',f:['roc'],t:['prc'],lim:1,note:'Expelled the Chinese garrison in 1912 and declared independence in 1913; de facto independent, not formally recognized by other states.'}],
['manchukuo','Manchukuo','1932-03-01','1945-08-18',{f:['roc'],t:['roc'],lim:1,note:'Japanese puppet state in Manchuria.',aka:'Manchuria'}],
['dzungar','Dzungar Khanate','1634','1757',{t:['qing'],q:'Q1923401',aka:'Zunghar, Oirat, Dzungaria, Xinjiang',note:'Founded by Erdeni Batur, who united the Oirat tribes. Destroyed by the Qing conquest of 1755–57.'}],
['japan','Japan',null,null,{note:'Divided among warring daimyo in the Sengoku period until Nobunaga, Hideyoshi and Ieyasu reunified it (shown as continuous).',n:[[null,'Japan (Ashikaga)'],['1573-09-02','Japan (Oda–Toyotomi)'],['1603-03-24','Tokugawa shogunate'],['1868-01-03','Empire of Japan'],['1947-05-03','Japan']],aka:'Empire of Japan, Tokugawa, Meiji, Ashikaga, Sengoku, Nobunaga, Hideyoshi',q:'Q17'}],
['ezo','Republic of Ezo','1869-01-27','1869-06-27',{f:['japan'],t:['japan'],lim:1,q:'Q714006',aka:'Hokkaido, Boshin War'}],
['ryukyu','Ryukyu Kingdom',null,'1879-04-04',{t:['japan'],q:'Q28025',aka:'Okinawa, Loochoo',note:'A tributary of both China and Satsuma; annexed by Japan as Okinawa Prefecture.'}],
['korea1','Korean Empire',null,'1910-08-29',{t:['japan'],n:[[null,'Joseon'],['1897-10-12','Korean Empire']],aka:'Joseon, Korea',q:'Q28233'}],
['skorea','South Korea','1948-08-15',null,{f:['japan'],r:'korea1',aka:'Republic of Korea, ROK',q:'Q884'}],
['nkorea','North Korea','1948-09-09',null,{f:['japan'],aka:"Democratic People's Republic of Korea, DPRK",q:'Q423'}]
];
